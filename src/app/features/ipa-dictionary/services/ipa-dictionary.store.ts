import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal, type WritableSignal } from '@angular/core';

import { RoleService } from '../../../entities/auth';
import {
  EMPTY_IPA_STATE,
  IPA_SIMILAR_SYMBOLS,
  IpaNotationApiService,
  readIpaDisplayMode,
  writeIpaDisplayMode,
  type IpaAsyncState,
  type IpaCheckRow,
  type IpaConsonantGridRow,
  type IpaConsonantPivotRow,
  type IpaCoverageRow,
  type IpaDisplayMode,
  type IpaGlyphRow,
  type IpaListResult,
  type IpaNonpulmonicRow,
  type IpaOrphanRow,
  type IpaOrthographyReportRow,
  type IpaOtherSymbolRow,
  type IpaPhonemeRow,
  type IpaResourceId,
  type IpaSegmentRow,
  type IpaSuprasegmentalRow,
  type IpaSymbolDetails,
  type IpaVowelGridRow,
  type IpaVowelPivotRow,
} from '../../../entities/ipa';

/** Человеческое сообщение об ошибке загрузки. */
const toErrorMessage = (error: unknown): string => {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401 || error.status === 403) {
      return 'Нет доступа к IPA-данным. Войдите под подходящей ролью.';
    }
    if (error.status === 0) {
      return 'Сеть недоступна. Проверьте подключение и повторите.';
    }
    if (error.status >= 500) {
      return 'Сервер временно недоступен. Повторите позже.';
    }
  }
  return 'Не удалось загрузить данные IPA.';
};

/**
 * Store раздела IPA.
 *
 * @remarks
 * Хранит сигналы состояния по каждому ресурсу, кэширует успешные загрузки и
 * дедуплицирует одновременные запросы. Диагностические ресурсы (`check*`) не
 * запрашиваются без роли автора/администратора. Состояние выбранного символа
 * и режима общее для всех страниц раздела.
 */
@Injectable({ providedIn: 'root' })
export class IpaDictionaryStore {
  private readonly api = inject(IpaNotationApiService);
  private readonly roles = inject(RoleService);

  private readonly cache = new Set<IpaResourceId>();
  private readonly inFlight = new Map<IpaResourceId, Promise<void>>();
  private segmentToken = 0;

  readonly vowelPivot = signal<IpaAsyncState<IpaVowelPivotRow>>(EMPTY_IPA_STATE);
  readonly vowelGrid = signal<IpaAsyncState<IpaVowelGridRow>>(EMPTY_IPA_STATE);
  readonly consonantPivot = signal<IpaAsyncState<IpaConsonantPivotRow>>(EMPTY_IPA_STATE);
  readonly consonantGrid = signal<IpaAsyncState<IpaConsonantGridRow>>(EMPTY_IPA_STATE);
  readonly otherSymbols = signal<IpaAsyncState<IpaOtherSymbolRow>>(EMPTY_IPA_STATE);
  readonly nonpulmonic = signal<IpaAsyncState<IpaNonpulmonicRow>>(EMPTY_IPA_STATE);
  readonly suprasegmental = signal<IpaAsyncState<IpaSuprasegmentalRow>>(EMPTY_IPA_STATE);
  readonly phonemes = signal<IpaAsyncState<IpaPhonemeRow>>(EMPTY_IPA_STATE);
  readonly inventory = signal<IpaAsyncState<IpaGlyphRow>>(EMPTY_IPA_STATE);
  readonly segment = signal<IpaAsyncState<IpaSegmentRow>>(EMPTY_IPA_STATE);
  readonly checks = signal<IpaAsyncState<IpaCheckRow>>(EMPTY_IPA_STATE);
  readonly checkSummary = signal<IpaAsyncState<IpaOrthographyReportRow>>(EMPTY_IPA_STATE);
  readonly orphans = signal<IpaAsyncState<IpaOrphanRow>>(EMPTY_IPA_STATE);
  readonly coverage = signal<IpaAsyncState<IpaCoverageRow>>(EMPTY_IPA_STATE);

  /** Выбранный символ для панели. */
  readonly selectedSymbol = signal<string | null>(null);

  /** Текущий режим отображения. */
  readonly mode = signal<IpaDisplayMode>(readIpaDisplayMode());

  /** Последний ввод сегментации. */
  readonly segmentInput = signal('');

  /** Доступ к диагностическим инструментам. */
  readonly canUseTools = this.roles.canCreateContent;

  /** Детали выбранного символа из уже загруженных списков. */
  readonly symbolDetails = computed<IpaSymbolDetails | null>(() => {
    const symbol = this.selectedSymbol();
    if (!symbol) {
      return null;
    }
    const phoneme = this.phonemes().items.find((row) => row.ipa === symbol);
    if (phoneme) {
      return {
        symbol,
        ipaNumber: phoneme.ipaNumber,
        xsampa: phoneme.xsampa,
        phoneticNotes: phoneme.phoneticNotes,
        phonemeType: phoneme.phonemeType,
        letterClass: '',
      };
    }
    const vowel = this.vowelGrid().items.find((row) => row.ipa === symbol);
    if (vowel) {
      return {
        symbol,
        ipaNumber: vowel.ipaNumber,
        xsampa: vowel.xsampa,
        phoneticNotes: vowel.phoneticNotes,
        phonemeType: vowel.height,
        letterClass: '',
      };
    }
    const consonant = this.consonantGrid().items.find((row) => row.ipa === symbol);
    if (consonant) {
      return {
        symbol,
        ipaNumber: consonant.ipaNumber,
        xsampa: consonant.xsampa,
        phoneticNotes: consonant.phoneticNotes,
        phonemeType: consonant.manner,
        letterClass: '',
      };
    }
    const other =
      this.otherSymbols().items.find((row) => row.ipa === symbol) ??
      this.nonpulmonic().items.find((row) => row.ipa === symbol);
    if (other) {
      return {
        symbol,
        ipaNumber: other.ipaNumber,
        xsampa: other.xsampa,
        phoneticNotes: other.phoneticNotes,
        phonemeType: other.manner,
        letterClass: '',
      };
    }
    const supra = this.suprasegmental().items.find((row) => row.ipa === symbol);
    if (supra) {
      return {
        symbol,
        ipaNumber: supra.ipaNumber,
        xsampa: supra.xsampa,
        phoneticNotes: supra.phoneticNotes,
        phonemeType: supra.phonemeType,
        letterClass: '',
      };
    }
    const glyph = this.inventory().items.find((row) => row.glyph === symbol);
    return {
      symbol,
      ipaNumber: null,
      xsampa: '',
      phoneticNotes: '',
      phonemeType: '',
      letterClass: glyph?.letterClass ?? '',
    };
  });

  /** Похожие символы для панели. */
  readonly similarSymbols = computed<readonly string[]>(() => {
    const symbol = this.selectedSymbol();
    return symbol ? (IPA_SIMILAR_SYMBOLS[symbol] ?? []) : [];
  });

  /** Открывает панель символа. */
  selectSymbol(symbol: string | null): void {
    this.selectedSymbol.set(symbol);
  }

  /** Закрывает панель символа. */
  clearSymbol(): void {
    this.selectedSymbol.set(null);
  }

  /** Меняет режим и запоминает выбор. */
  setMode(mode: IpaDisplayMode): void {
    this.mode.set(mode);
    writeIpaDisplayMode(mode);
  }

  loadVowelPivot(force = false): Promise<void> {
    return this.load('vowel-pivot', this.vowelPivot, () => this.api.listVowelPivot(), force);
  }

  loadVowelGrid(force = false): Promise<void> {
    return this.load('vowel-grid', this.vowelGrid, () => this.api.listVowelGrid(), force);
  }

  loadConsonantPivot(force = false): Promise<void> {
    return this.load(
      'consonant-pivot',
      this.consonantPivot,
      () => this.api.listConsonantPivot(),
      force,
    );
  }

  loadConsonantGrid(force = false): Promise<void> {
    return this.load(
      'consonant-grid',
      this.consonantGrid,
      () => this.api.listConsonantGrid(),
      force,
    );
  }

  loadOtherSymbols(force = false): Promise<void> {
    return this.load('other-symbols', this.otherSymbols, () => this.api.listOtherSymbols(), force);
  }

  loadNonpulmonic(force = false): Promise<void> {
    return this.load('nonpulmonic', this.nonpulmonic, () => this.api.listNonpulmonic(), force);
  }

  loadSuprasegmental(force = false): Promise<void> {
    return this.load(
      'suprasegmental',
      this.suprasegmental,
      () => this.api.listSuprasegmental(),
      force,
    );
  }

  loadPhonemes(force = false): Promise<void> {
    return this.load('phonemes', this.phonemes, () => this.api.listPhonemes(), force);
  }

  loadInventory(force = false): Promise<void> {
    return this.load('inventory', this.inventory, () => this.api.listInventory(), force);
  }

  loadChecks(force = false): Promise<void> {
    return this.loadTools('check', this.checks, () => this.api.listChecks(), force);
  }

  loadCheckSummary(force = false): Promise<void> {
    return this.loadTools(
      'check-summary',
      this.checkSummary,
      () => this.api.getCheckSummary(),
      force,
    );
  }

  loadOrphans(force = false): Promise<void> {
    return this.loadTools('orphans', this.orphans, () => this.api.listOrphans(), force);
  }

  loadCoverage(force = false): Promise<void> {
    return this.loadTools('coverage', this.coverage, () => this.api.listCoverage(), force);
  }

  /**
   * Сегментирует строку и сохраняет результат.
   *
   * @param ipa - Входная строка; пустая строка очищает результат без запроса.
   */
  async runSegment(ipa: string): Promise<void> {
    const input = ipa.trim();
    this.segmentInput.set(input);
    const token = ++this.segmentToken;

    if (!input) {
      this.segment.set({ ...EMPTY_IPA_STATE, status: 'success' });
      return;
    }

    this.segment.set({ status: 'loading', items: [], total: 0, error: null });
    try {
      const result = await this.api.segment(input);
      if (token !== this.segmentToken) {
        return;
      }
      this.segment.set({
        status: 'success',
        items: result.items,
        total: result.total,
        error: null,
      });
    } catch (error) {
      if (token !== this.segmentToken) {
        return;
      }
      this.segment.set({
        status: 'error',
        items: [],
        total: 0,
        error: toErrorMessage(error),
      });
    }
  }

  /** Общая загрузка ресурса с кэшем и дедупликацией. */
  private load<T>(
    id: IpaResourceId,
    target: WritableSignal<IpaAsyncState<T>>,
    fetcher: () => Promise<IpaListResult<T>>,
    force: boolean,
  ): Promise<void> {
    if (!force && this.cache.has(id)) {
      return Promise.resolve();
    }
    const existing = this.inFlight.get(id);
    if (existing) {
      return existing;
    }

    target.set({ status: 'loading', items: target().items, total: target().total, error: null });
    const task = fetcher()
      .then((result) => {
        target.set({
          status: 'success',
          items: result.items,
          total: result.total,
          error: null,
        });
        this.cache.add(id);
      })
      .catch((error: unknown) => {
        this.cache.delete(id);
        target.set({ status: 'error', items: [], total: 0, error: toErrorMessage(error) });
      })
      .finally(() => {
        this.inFlight.delete(id);
      });

    this.inFlight.set(id, task);
    return task;
  }

  /** Загрузка диагностического ресурса только при наличии роли. */
  private loadTools<T>(
    id: IpaResourceId,
    target: WritableSignal<IpaAsyncState<T>>,
    fetcher: () => Promise<IpaListResult<T>>,
    force: boolean,
  ): Promise<void> {
    if (!this.canUseTools()) {
      target.set({ ...EMPTY_IPA_STATE, status: 'success' });
      return Promise.resolve();
    }
    return this.load(id, target, fetcher, force);
  }
}
