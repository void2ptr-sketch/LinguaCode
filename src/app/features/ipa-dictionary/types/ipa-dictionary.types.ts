/** Фильтры сетки гласных. */
export type IpaVowelFilters = {
  readonly query: string;
  readonly height: readonly string[];
  readonly backness: readonly string[];
  readonly roundedness: readonly string[];
};

/** Фильтры сетки согласных. */
export type IpaConsonantFilters = {
  readonly query: string;
  readonly manner: readonly string[];
  readonly place: readonly string[];
  readonly voicing: readonly string[];
};

/** Фильтры каталога фонем. */
export type IpaPhonemeFilters = {
  readonly query: string;
  readonly type: readonly string[];
  readonly tone: readonly string[];
};

/** Пустые фильтры гласных. */
export const EMPTY_VOWEL_FILTERS: IpaVowelFilters = {
  query: '',
  height: [],
  backness: [],
  roundedness: [],
};

/** Пустые фильтры согласных. */
export const EMPTY_CONSONANT_FILTERS: IpaConsonantFilters = {
  query: '',
  manner: [],
  place: [],
  voicing: [],
};

/** Пустые фильтры каталога. */
export const EMPTY_PHONEME_FILTERS: IpaPhonemeFilters = {
  query: '',
  type: [],
  tone: [],
};
