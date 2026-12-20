import { IPA_SEARCH_SYNONYMS, IPA_TERMS, type IpaTerm } from '../model';

/** Приводит запрос к нижнему регистру и убирает краевые пробелы. */
export const normalizeIpaQuery = (query: string): string => query.trim().toLowerCase();

/**
 * Расширяет бытовой запрос синонимами.
 *
 * @remarks
 * «звук th» → `['θ', 'ð', 'зубной', 'фрикативный']`, «верхний гласный» →
 * `['height', 'i', 'u', ...]`. Если запрос не найден в словаре синонимов,
 * возвращается пустой массив.
 */
export const resolveIpaSynonyms = (query: string): readonly string[] => {
  const normalized = normalizeIpaQuery(query);
  if (!normalized) {
    return [];
  }
  const exact = IPA_SEARCH_SYNONYMS[normalized];
  if (exact) {
    return exact;
  }
  for (const [key, values] of Object.entries(IPA_SEARCH_SYNONYMS)) {
    if (key.includes(normalized) || normalized.includes(key)) {
      return values;
    }
  }
  return [];
};

/**
 * Проверяет, соответствует ли текст запросу с учётом синонимов.
 *
 * @param text - Проверяемый текст (символ, термин, заметка).
 * @param query - Пользовательский запрос.
 */
export const matchesIpaQuery = (text: string, query: string): boolean => {
  const normalized = normalizeIpaQuery(query);
  if (!normalized) {
    return true;
  }
  const haystack = text.toLowerCase();
  if (haystack.includes(normalized)) {
    return true;
  }
  return resolveIpaSynonyms(normalized).some((synonym) => haystack.includes(synonym.toLowerCase()));
};

/** Ищет термин глоссария по id. */
export const findIpaTerm = (id: string | null): IpaTerm | null =>
  id ? (IPA_TERMS.find((term) => term.id === id) ?? null) : null;

/**
 * Поиск по глоссарию: термин, простое объяснение, определение и синонимы.
 *
 * @param query - Пользовательский запрос (может быть пустым — тогда весь список).
 */
export const searchIpaTerms = (query: string): readonly IpaTerm[] => {
  const normalized = normalizeIpaQuery(query);
  if (!normalized) {
    return IPA_TERMS;
  }
  const synonyms = resolveIpaSynonyms(normalized);
  return IPA_TERMS.filter((term) => {
    const haystack = `${term.term} ${term.simple} ${term.definition} ${term.example}`.toLowerCase();
    return (
      haystack.includes(normalized) ||
      synonyms.some((synonym) => haystack.includes(synonym.toLowerCase()))
    );
  });
};
