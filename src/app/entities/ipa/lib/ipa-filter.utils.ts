/**
 * Уникальные непустые значения поля — для построения фильтров.
 *
 * @param items - Строки ресурса.
 * @param pick - Извлекатель значения.
 */
export const uniqueIpaValues = <T>(
  items: readonly T[],
  pick: (item: T) => string,
): readonly string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const value = pick(item).trim();
    if (!value || seen.has(value)) {
      continue;
    }
    seen.add(value);
    result.push(value);
  }
  return result.sort((a, b) => a.localeCompare(b));
};

/**
 * Проверяет, что значение входит в выбранный набор.
 *
 * @remarks
 * Пустой набор означает «фильтр не задан» — подходит любое значение.
 */
export const matchesIpaFilter = (value: string, selected: readonly string[]): boolean =>
  selected.length === 0 || selected.includes(value);
