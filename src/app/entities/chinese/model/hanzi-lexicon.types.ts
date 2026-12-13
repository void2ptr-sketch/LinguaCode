/**
 * Типы словарной подсистемы Hanzi.
 *
 * @remarks
 * Здесь собраны алиасы DTO из сгенерированных Orval-моделей и нормализованные
 * view-типы, которые возвращают сервисы `entities/chinese/api`. Слой `features`
 * не должен знать о «сырых» формах ответов (`{data}`, `{items}`, `{systems}`).
 */
import type {
  HanziAudioResponse,
  HanziComponentResponse,
  HanziEntry,
  HanziEntryBatch,
  HanziEntryManifestResponse,
  HanziLexeme,
  HanziLexemeGlyphResponse,
  HanziLexemeLevelResponse,
  HanziLexemeSummary,
  HanziLevelResponse,
  HanziLicenseResponse,
  HanziRadicalResponse,
  HanziReadingResponse,
  HanziReferenceSystemResponse,
  HanziRelationResponse,
  HanziSearchItemResponse,
  HanziSearchResponse,
  HanziSenseExampleResponse,
  HanziSenseResponse,
  HanziTokenLexemeResponse,
  HanziTokenResponse,
  HanziVariantResponse,
} from '../../../shared/api/generated/models';

/** Максимальный размер батча `/hanzi/entry/batch`. */
export const HANZI_ENTRY_BATCH_LIMIT = 100;

/** Максимальная длина текста для `/hanzi/tokenize` (в графемах). */
export const HANZI_TOKENIZE_MAX_GRAPHEMES = 2000;

// ===== DTO aliases =====
export type HanziEntryDto = HanziEntry;
export type HanziLexemeDto = HanziLexeme;
export type HanziLexemeSummaryDto = HanziLexemeSummary;
export type HanziEntryManifestDto = HanziEntryManifestResponse;
export type HanziSearchItemDto = HanziSearchItemResponse;
export type HanziSearchResponseDto = HanziSearchResponse;
export type HanziEntryBatchDto = HanziEntryBatch;
export type HanziSenseDto = HanziSenseResponse;
export type HanziSenseExampleDto = HanziSenseExampleResponse;
export type HanziReadingDto = HanziReadingResponse;
export type HanziComponentDto = HanziComponentResponse;
export type HanziVariantDto = HanziVariantResponse;
export type HanziRelationDto = HanziRelationResponse;
export type HanziLevelDto = HanziLevelResponse;
export type HanziLexemeLevelDto = HanziLexemeLevelResponse;
export type HanziLexemeGlyphDto = HanziLexemeGlyphResponse;
export type HanziAudioDto = HanziAudioResponse;
export type HanziLicenseDto = HanziLicenseResponse;
export type HanziRadicalDto = HanziRadicalResponse;
export type HanziReferenceSystemDto = HanziReferenceSystemResponse;
export type HanziTokenDto = HanziTokenResponse;
export type HanziTokenLexemeDto = HanziTokenLexemeResponse;

// ===== Normalised view types =====

/** Фильтры поиска, синхронизируемые с query params. */
export type HanziSearchFilters = {
  scheme?: string;
  system?: string;
  version?: string;
  level?: string;
  radical?: string;
  pageSize?: number;
  sort?: string;
};

/** Полный набор параметров поиска иероглифов. */
export type HanziSearchQuery = HanziSearchFilters & {
  query?: string;
  page?: number;
};

/** Нормализованная страница поиска иероглифов. */
export type HanziSearchResult = {
  items: HanziSearchItemDto[];
  page: number;
  pageSize: number;
  total: number;
  sort: string | null;
};

/** Режим сопоставления текста в `/hanzi/lexeme`. */
export type HanziLexemeMatch = 'exact' | 'contains' | 'pinyin' | 'palladius';

/** Параметры поиска слов и фраз (`GET /hanzi/lexeme`). */
export type HanziLexemeSearchQuery = {
  text?: string;
  glyph?: string;
  match?: HanziLexemeMatch;
  sort?: string;
  page?: number;
  pageSize?: number;
};

/** Нормализованный результат поиска лексем. */
export type HanziLexemeSearchResult = {
  items: HanziLexemeSummaryDto[];
  total: number;
  page: number;
  pageSize: number;
  sort: string | null;
};

/** Нормализованный результат батч-запроса статей. */
export type HanziEntryBatchResult = {
  items: Record<string, HanziEntryDto>;
  order: string[];
  missing: string[];
};

/** Нормализованный результат токенизации. */
export type HanziTokenizeResult = {
  tokens: HanziTokenDto[];
};

/** Пара источника и лицензии для агрегированной атрибуции. */
export type HanziLicenseSource = {
  source: string;
  license: string;
};

/** Субъект словарной статьи. */
export type HanziArticleSubject =
  { kind: 'glyph'; entry: HanziEntryDto } | { kind: 'lexeme'; lexeme: HanziLexemeDto };
