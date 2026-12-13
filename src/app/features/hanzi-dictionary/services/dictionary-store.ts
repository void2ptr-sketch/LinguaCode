import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';

import { HanziEntryApiService, HanziLexiconApiService } from '../../../entities/chinese/api';
import type {
  HanziEntryDto,
  HanziLexemeDto,
  HanziLexemeSearchResult,
  HanziRadicalDto,
  HanziReferenceSystemDto,
  HanziSearchFilters,
  HanziSearchResult,
} from '../../../entities/chinese/model';
import type {
  DictionaryHistoryEntry,
  DictionarySearchMode,
  DictionarySearchState,
  DictionaryScript,
} from '../types/dictionary-search.types';
import { EMPTY_DICTIONARY_SEARCH_STATE } from '../types/dictionary-search.types';
import { buildSearchQueries } from '../utils/search-input.utils';

/** Ключ локальной истории просмотров. */
export const DICTIONARY_HISTORY_STORAGE_KEY = 'lingua-code.hanzi-dictionary.history';

/** Лимит записей истории. */
const HISTORY_LIMIT = 50;

/** Код ошибки «датасет ещё не собран». */
const DATASET_NOT_READY = 'HANZI_DATASET_NOT_READY';

const errorCode = (error: unknown): string | null => {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return null;
  }
  return (error.error as { code?: string }).code ?? null;
};

const readHistory = (): DictionaryHistoryEntry[] => {
  try {
    const raw = localStorage.getItem(DICTIONARY_HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is DictionaryHistoryEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as DictionaryHistoryEntry).kind === 'string' &&
        typeof (item as DictionaryHistoryEntry).id === 'string',
    );
  } catch {
    return [];
  }
};

const writeHistory = (history: readonly DictionaryHistoryEntry[]): void => {
  try {
    localStorage.setItem(DICTIONARY_HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Приватный режим/квота — история просто не сохраняется.
  }
};

const uniqueBy = <T>(items: readonly T[], key: (item: T) => string): T[] => {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const id = key(item);
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push(item);
  }
  return result;
};

/**
 * Store словарной подсистемы Hanzi.
 *
 * @remarks
 * Управляет поиском, кэшем статей, историей просмотров и справочниками.
 * Состояние — Angular signals; HTTP — только через `entities/chinese/api`.
 */
@Injectable({ providedIn: 'root' })
export class DictionaryStore {
  private readonly entryApi = inject(HanziEntryApiService);
  private readonly lexiconApi = inject(HanziLexiconApiService);

  private readonly entryCache = new Map<string, HanziEntryDto>();
  private readonly lexemeCache = new Map<string, HanziLexemeDto>();
  private searchToken = 0;

  readonly searchState = signal<DictionarySearchState>(EMPTY_DICTIONARY_SEARCH_STATE);
  readonly filters = signal<HanziSearchFilters>({ pageSize: 50, sort: 'frequency' });
  readonly script = signal<DictionaryScript>('empty');
  readonly history = signal<DictionaryHistoryEntry[]>(readHistory());
  readonly referenceSystems = signal<HanziReferenceSystemDto[]>([]);
  readonly radicals = signal<HanziRadicalDto[]>([]);

  readonly hasResults = computed(() => {
    const state = this.searchState();
    return state.glyphs.length > 0 || state.lexemes.length > 0;
  });

  readonly cyrillicHint = computed(() => this.script() === 'cyrillic');

  /** Выполняет поиск с отменой устаревших ответов. */
  async search(query: string, mode: DictionarySearchMode): Promise<void> {
    const token = ++this.searchToken;
    const { script, queries } = buildSearchQueries(query, mode);
    this.script.set(script);

    if (queries.length === 0) {
      this.searchState.set({
        ...EMPTY_DICTIONARY_SEARCH_STATE,
        status: query.trim() ? 'empty' : 'idle',
        query: query.trim(),
        mode,
        pageSize: this.filters().pageSize ?? 50,
        datasetNotReady: false,
      });
      return;
    }

    this.searchState.update((state) => ({
      ...state,
      status: 'loading',
      query: query.trim(),
      mode,
      error: null,
      datasetNotReady: false,
    }));

    const filters = this.filters();
    const glyphResults: HanziSearchResult[] = [];
    const lexemeResults: HanziLexemeSearchResult[] = [];

    try {
      for (const searchQuery of queries) {
        glyphResults.push(await this.lexiconApi.searchGlyphs({ ...filters, query: searchQuery }));
        lexemeResults.push(await this.lexiconApi.searchLexemes(searchQuery));
      }

      if (token !== this.searchToken) {
        return;
      }

      const glyphs = uniqueBy(
        glyphResults.flatMap((result) => result.items),
        (item) => item.glyph ?? '',
      );
      const lexemes = uniqueBy(
        lexemeResults.flatMap((result) => result.items),
        (item) => item.id ?? item.text ?? '',
      );
      const totalGlyphs = glyphResults.reduce((sum, result) => sum + result.total, 0);
      const totalLexemes = lexemeResults.reduce((sum, result) => sum + result.total, 0);

      this.searchState.update((state) => ({
        ...state,
        status: glyphs.length > 0 || lexemes.length > 0 ? 'ready' : 'empty',
        glyphs,
        lexemes,
        totalGlyphs,
        totalLexemes,
        page: glyphResults[0]?.page ?? 0,
        pageSize: filters.pageSize ?? glyphResults[0]?.pageSize ?? 50,
        error: null,
        datasetNotReady: false,
      }));
    } catch (error) {
      if (token !== this.searchToken) {
        return;
      }

      const datasetNotReady = errorCode(error) === DATASET_NOT_READY;
      this.searchState.update((state) => ({
        ...state,
        status: 'error',
        error: datasetNotReady
          ? 'Датасет словаря ещё не собран на сервере.'
          : 'Не удалось выполнить поиск. Попробуйте позже.',
        datasetNotReady,
      }));
    }
  }

  /** Сбрасывает результаты поиска. */
  reset(): void {
    this.searchToken += 1;
    this.script.set('empty');
    this.searchState.set(EMPTY_DICTIONARY_SEARCH_STATE);
  }

  /** Меняет фильтры и возвращает новое значение. */
  updateFilters(patch: Partial<HanziSearchFilters>): HanziSearchFilters {
    const next = { ...this.filters(), ...patch };
    this.filters.set(next);
    return next;
  }

  /** Загружает статью иероглифа с сессионным кэшем. */
  async loadEntry(glyph: string): Promise<HanziEntryDto | null> {
    const key = glyph.normalize('NFC').trim();
    if (!key) {
      return null;
    }

    const cached = this.entryCache.get(key);
    if (cached) {
      return cached;
    }

    const entry = await this.entryApi.getEntry(key);
    if (entry) {
      this.entryCache.set(key, entry);
    }
    return entry;
  }

  /** Загружает лексему с сессионным кэшем. */
  async loadLexeme(id: string): Promise<HanziLexemeDto | null> {
    const key = id.trim();
    if (!key) {
      return null;
    }

    const cached = this.lexemeCache.get(key);
    if (cached) {
      return cached;
    }

    const lexeme = await this.lexiconApi.getLexeme(key);
    if (lexeme) {
      this.lexemeCache.set(key, lexeme);
    }
    return lexeme;
  }

  /** Загружает справочник систем HSK/TOCFL (один раз за сессию). */
  async loadReferenceSystems(): Promise<HanziReferenceSystemDto[]> {
    if (this.referenceSystems().length > 0) {
      return this.referenceSystems();
    }
    const systems = await this.lexiconApi.getReferenceSystems();
    this.referenceSystems.set(systems);
    return systems;
  }

  /** Загружает каталог радикалов (один раз за сессию). */
  async loadRadicals(): Promise<HanziRadicalDto[]> {
    if (this.radicals().length > 0) {
      return this.radicals();
    }
    const radicals = await this.lexiconApi.getRadicals();
    this.radicals.set(radicals);
    return radicals;
  }

  /** Добавляет статью в локальную историю. */
  remember(entry: DictionaryHistoryEntry): void {
    const next = [entry, ...this.history().filter((item) => item.id !== entry.id)].slice(
      0,
      HISTORY_LIMIT,
    );
    this.history.set(next);
    writeHistory(next);
  }

  /** Возвращает запись истории для статьи. */
  visitedAt(kind: 'glyph' | 'lexeme', id: string): string | undefined {
    return this.history().find((item) => item.kind === kind && item.id === id)?.visitedAt;
  }

  /** Очищает локальную историю. */
  clearHistory(): void {
    this.history.set([]);
    try {
      localStorage.removeItem(DICTIONARY_HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
