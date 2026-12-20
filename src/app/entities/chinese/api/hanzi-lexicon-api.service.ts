import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { HanziLexemeService } from '../../../shared/api/generated/hanzi-lexeme';
import { HanziRadicalsService } from '../../../shared/api/generated/hanzi-radicals';
import { HanziReferenceService } from '../../../shared/api/generated/hanzi-reference';
import { HanziSearchService } from '../../../shared/api/generated/hanzi-search';
import { HanziTokenizationService } from '../../../shared/api/generated/hanzi-tokenization';
import {
  HANZI_TOKENIZE_MAX_GRAPHEMES,
  type HanziLexemeDto,
  type HanziLexemeSearchQuery,
  type HanziLexemeSearchResult,
  type HanziRadicalDto,
  type HanziReferenceSystemDto,
  type HanziSearchQuery,
  type HanziSearchResult,
  type HanziTokenizeResult,
} from '../model/hanzi-lexicon.types';
import {
  normalizeLexemeSearchResponse,
  normalizeSearchResponse,
  normalizeTokenizeResponse,
  toRadicals,
  toReferenceSystems,
  unwrapData,
} from './hanzi-dto.adapter';

/** Таймаут одного запроса (мс). */
const HANZI_REQUEST_TIMEOUT_MS = 10_000;

/**
 * Заголовки, запрещающие браузеру отдавать закешированный ответ поиска.
 *
 * @remarks
 * Бэкенд помечает ответы `/hanzi/search` и `/hanzi/lexeme` как
 * `Cache-Control: max-age=3600, public`, но не отдаёт валидаторов (ETag/Last-Modified).
 * После импорта данных браузер до часа показывает старую выдачу (например, пустую),
 * поэтому поиск принудительно ревалидируется.
 */
const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
} as const;

/** Код программной ошибки: текст для токенизации слишком длинный. */
export const HANZI_TOKENIZE_TOO_LONG = 'HANZI_TOKENIZE_TOO_LONG';

const hasStatus = (error: unknown, status: number): boolean =>
  error instanceof HttpErrorResponse && error.status === status;

const hasCode = (error: unknown, code: string): boolean => {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return false;
  }
  return (error.error as { code?: string }).code === code;
};

/**
 * Read-only транспорт поиска и лексики словаря Hanzi.
 *
 * @remarks
 * Все методы возвращают нормализованные view-типы; компоненты не работают с
 * обёртками `{data}`/`{items}`/`{systems}` и «плоскими» ответами напрямую.
 */
@Injectable({ providedIn: 'root' })
export class HanziLexiconApiService {
  private readonly searchService = inject(HanziSearchService);
  private readonly lexemeService = inject(HanziLexemeService);
  private readonly tokenizationService = inject(HanziTokenizationService);
  private readonly radicalsService = inject(HanziRadicalsService);
  private readonly referenceService = inject(HanziReferenceService);

  /** Поиск иероглифов с фильтрами и 0-based пагинацией. */
  async searchGlyphs(params: HanziSearchQuery): Promise<HanziSearchResult> {
    const response = await firstValueFrom(
      this.searchService
        .hanziSearch(
          {
            ...(params.query?.trim() ? { query: params.query.trim() } : {}),
            ...(params.scheme ? { scheme: params.scheme } : {}),
            ...(params.system ? { system: params.system } : {}),
            ...(params.version ? { version: params.version } : {}),
            ...(params.level ? { level: params.level } : {}),
            ...(params.radical ? { radical: params.radical } : {}),
            ...(params.page !== undefined ? { page: params.page } : {}),
            ...(params.pageSize !== undefined ? { pageSize: params.pageSize } : {}),
            ...(params.sort ? { sort: params.sort } : {}),
          },
          { headers: NO_CACHE_HEADERS },
        )
        .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return normalizeSearchResponse(response);
  }

  /**
   * Поиск слов и фраз по тексту, пиньиню или графеме в составе.
   *
   * @remarks
   * `match=contains` ищет подстроку (например, `撒` → `撒谎`, `撒娇`);
   * `glyph` возвращает слова, в состав которых входит указанная графема.
   */
  async searchLexemes(params: HanziLexemeSearchQuery): Promise<HanziLexemeSearchResult> {
    const text = params.text?.trim();
    const glyph = params.glyph?.trim();
    if (!text && !glyph) {
      return {
        items: [],
        total: 0,
        page: params.page ?? 0,
        pageSize: params.pageSize ?? 0,
        sort: params.sort ?? null,
      };
    }

    const response = await firstValueFrom(
      this.lexemeService
        .hanziLexemeSearch(
          {
            ...(text ? { text } : {}),
            ...(glyph ? { glyph } : {}),
            ...(params.match ? { match: params.match } : {}),
            ...(params.sort ? { sort: params.sort } : {}),
            ...(params.page !== undefined ? { page: params.page } : {}),
            ...(params.pageSize !== undefined ? { pageSize: params.pageSize } : {}),
          },
          { headers: NO_CACHE_HEADERS },
        )
        .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return normalizeLexemeSearchResponse(response);
  }

  /** Загружает лексему по `id`; `null` — не найдена. */
  async getLexeme(id: string): Promise<HanziLexemeDto | null> {
    const normalized = id.trim();
    if (!normalized) {
      return null;
    }

    try {
      const response = await firstValueFrom(
        this.lexemeService
          .hanziLexemeGet(encodeURIComponent(normalized))
          .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
      );
      return unwrapData(response);
    } catch (error) {
      if (hasStatus(error, 404) || hasCode(error, 'HANZI_LEXEME_NOT_FOUND')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Токенизирует текст с раскрытием лексем.
   *
   * @throws `Error` с кодом {@link HANZI_TOKENIZE_TOO_LONG}, если текст длиннее
   * {@link HANZI_TOKENIZE_MAX_GRAPHEMES} графем.
   */
  async tokenize(text: string, mode?: string): Promise<HanziTokenizeResult> {
    const normalized = text.trim();
    if (!normalized) {
      return { tokens: [] };
    }

    if (Array.from(normalized).length > HANZI_TOKENIZE_MAX_GRAPHEMES) {
      throw new Error(HANZI_TOKENIZE_TOO_LONG);
    }

    const response = await firstValueFrom(
      this.tokenizationService
        .hanziTokenize({
          text: normalized,
          ...(mode ? { mode } : {}),
          expand: ['lexeme'],
        })
        .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return normalizeTokenizeResponse(response);
  }

  /** Каталог 214 радикалов Канси. */
  async getRadicals(): Promise<HanziRadicalDto[]> {
    const response = await firstValueFrom(
      this.radicalsService.hanziRadicalsList().pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toRadicals(response);
  }

  /** Справочник систем HSK/TOCFL и их уровней. */
  async getReferenceSystems(): Promise<HanziReferenceSystemDto[]> {
    const response = await firstValueFrom(
      this.referenceService.hanziReferenceSystems().pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toReferenceSystems(response);
  }
}
