import type { HanziLexemeSummaryDto, HanziSearchItemDto } from '../../../entities/chinese/model';

/** Режим поиска. `auto` определяет письменность по вводу. */
export type DictionarySearchMode = 'auto' | 'glyph' | 'pinyin' | 'definition';

/** Определённая письменность ввода. */
export type DictionaryScript = 'empty' | 'hanzi' | 'latin' | 'cyrillic' | 'other';

/** Состояние поиска. */
export type DictionarySearchStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

/** Нормализованное состояние результатов поиска. */
export type DictionarySearchState = {
  status: DictionarySearchStatus;
  query: string;
  mode: DictionarySearchMode;
  glyphs: HanziSearchItemDto[];
  lexemes: HanziLexemeSummaryDto[];
  totalGlyphs: number;
  totalLexemes: number;
  page: number;
  pageSize: number;
  lexemePage: number;
  lexemePageSize: number;
  error: string | null;
  datasetNotReady: boolean;
};

/** Запись локальной истории просмотров. */
export type DictionaryHistoryEntry = {
  kind: 'glyph' | 'lexeme';
  id: string;
  title: string;
  subtitle: string;
  visitedAt: string;
};

/** Значение по умолчанию для пустого состояния поиска. */
export const EMPTY_DICTIONARY_SEARCH_STATE: DictionarySearchState = {
  status: 'idle',
  query: '',
  mode: 'auto',
  glyphs: [],
  lexemes: [],
  totalGlyphs: 0,
  totalLexemes: 0,
  page: 0,
  pageSize: 50,
  lexemePage: 0,
  lexemePageSize: 50,
  error: null,
  datasetNotReady: false,
};
