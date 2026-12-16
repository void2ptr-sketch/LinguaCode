/**
 * Доменные типы раздела IPA-словаря (`/dictionary/ipa`).
 *
 * @remarks
 * DTO генератора (`shared/api/generated`) содержат опциональные поля и `null`.
 * Адаптер `entities/ipa/api` приводит их к этим типам: строки обрезаются по
 * краям, отсутствующие значения становятся пустой строкой / `null`. IPA-глифы
 * при этом **не** нормализуются по Unicode, чтобы не потерять combining marks.
 */

/** Идентификатор ресурса IPA: используется в кэше store и в маршрутах. */
export type IpaResourceId =
  | 'vowel-pivot'
  | 'vowel-grid'
  | 'consonant-pivot'
  | 'consonant-grid'
  | 'other-symbols'
  | 'nonpulmonic'
  | 'suprasegmental'
  | 'phonemes'
  | 'inventory'
  | 'segment'
  | 'check'
  | 'check-summary'
  | 'orphans'
  | 'coverage';

/** Статус асинхронной загрузки ресурса. */
export type IpaLoadStatus = 'idle' | 'loading' | 'success' | 'error';

/** Универсальное состояние загрузки списка. */
export type IpaAsyncState<T> = {
  readonly status: IpaLoadStatus;
  readonly items: readonly T[];
  readonly total: number;
  readonly error: string | null;
};

/** Пустое состояние до первого запроса. */
export const EMPTY_IPA_STATE: IpaAsyncState<never> = {
  status: 'idle',
  items: [],
  total: 0,
  error: null,
};

/** Результат развёрнутого ответа `{ data?, total? }`. */
export type IpaListResult<T> = {
  readonly items: readonly T[];
  readonly total: number;
};

/** Строка настенной таблицы гласных. */
export type IpaVowelPivotRow = {
  readonly rowOrder: number;
  readonly height: string;
  readonly frontUnr: string;
  readonly frontRnd: string;
  readonly nearfrontUnr: string;
  readonly nearfrontRnd: string;
  readonly centralUnr: string;
  readonly centralRnd: string;
  readonly nearbackUnr: string;
  readonly nearbackRnd: string;
  readonly backUnr: string;
  readonly backRnd: string;
};

/** Строка сетки гласных. */
export type IpaVowelGridRow = {
  readonly ipa: string;
  readonly ipaNumber: number | null;
  readonly xsampa: string;
  readonly height: string;
  readonly backness: string;
  readonly roundedness: string;
  readonly nasalization: string;
  readonly length: string;
  readonly phoneticNotes: string;
};

/** Строка настенной таблицы согласных. */
export type IpaConsonantPivotRow = {
  readonly rowOrder: number;
  readonly manner: string;
  readonly bilabialVl: string;
  readonly bilabialVd: string;
  readonly labiodentalVl: string;
  readonly labiodentalVd: string;
  readonly dentalVl: string;
  readonly dentalVd: string;
  readonly alveolarVl: string;
  readonly alveolarVd: string;
  readonly postalveolarVl: string;
  readonly postalveolarVd: string;
  readonly retroflexVl: string;
  readonly retroflexVd: string;
  readonly palatalVl: string;
  readonly palatalVd: string;
  readonly velarVl: string;
  readonly velarVd: string;
  readonly uvularVl: string;
  readonly uvularVd: string;
  readonly pharyngealVl: string;
  readonly pharyngealVd: string;
  readonly glottalVl: string;
  readonly glottalVd: string;
};

/** Строка сетки согласных. */
export type IpaConsonantGridRow = {
  readonly ipa: string;
  readonly ipaNumber: number | null;
  readonly xsampa: string;
  readonly manner: string;
  readonly place: string;
  readonly voicing: string;
  readonly phoneticNotes: string;
};

/** Прочие знаки IPA. */
export type IpaOtherSymbolRow = {
  readonly ipa: string;
  readonly ipaNumber: number | null;
  readonly xsampa: string;
  readonly manner: string;
  readonly place: string;
  readonly voicing: string;
  readonly phoneticNotes: string;
};

/** Непульмонические согласные. */
export type IpaNonpulmonicRow = {
  readonly ipa: string;
  readonly ipaNumber: number | null;
  readonly xsampa: string;
  readonly manner: string;
  readonly place: string;
  readonly voicing: string;
  readonly phoneticNotes: string;
};

/** Тоны и супрасегментальные единицы. */
export type IpaSuprasegmentalRow = {
  readonly ipa: string;
  readonly ipaNumber: number | null;
  readonly xsampa: string;
  readonly phonemeType: string;
  readonly tonalValue: string;
  readonly phoneticNotes: string;
};

/** Запись каталога фонем. */
export type IpaPhonemeRow = {
  readonly ipa: string;
  readonly ipaNumber: number | null;
  readonly xsampa: string;
  readonly phonemeType: string;
  readonly manner: string;
  readonly place: string;
  readonly voicing: string;
  readonly nasalization: string;
  readonly length: string;
  readonly tonalValue: string;
  readonly phoneticNotes: string;
};

/** Глиф инвентаря эталонной орфографии. */
export type IpaGlyphRow = {
  readonly glyph: string;
  readonly letterClass: string;
};

/** Сегмент строки IPA. */
export type IpaSegmentRow = {
  readonly seq: number;
  readonly symbol: string;
  readonly inInventory: boolean;
};

/** Строка диагностики сверки фонем. */
export type IpaCheckRow = {
  readonly langBcp47: string;
  readonly phonemeId: number | null;
  readonly ipa: string;
  readonly tier: string;
  readonly analysis: string;
};

/** Агрегат сводки сверки по языку. */
export type IpaOrthographyReportRow = {
  readonly langBcp47: string;
  readonly total: number;
  readonly exact: number;
  readonly composite: number;
  readonly orphan: number;
  readonly wellFormedPct: number;
};

/** Символ вне инвентаря. */
export type IpaOrphanRow = {
  readonly langBcp47: string;
  readonly phonemeId: number | null;
  readonly ipa: string;
  readonly unknownSymbols: string;
  readonly decomposition: string;
};

/** Покрытие глифа инвентаря. */
export type IpaCoverageRow = {
  readonly glyph: string;
  readonly letterClass: string;
  readonly usedTimes: number;
};

/** Детали выбранного символа для правой панели. */
export type IpaSymbolDetails = {
  readonly symbol: string;
  readonly ipaNumber: number | null;
  readonly xsampa: string;
  readonly phoneticNotes: string;
  readonly phonemeType: string;
  readonly letterClass: string;
};
