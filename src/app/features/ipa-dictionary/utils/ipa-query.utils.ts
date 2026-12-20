import type { ParamMap } from '@angular/router';

/** Читает строковый query-параметр (пустая строка → `''`). */
export const readIpaStringParam = (params: ParamMap, key: string): string =>
  params.get(key)?.trim() ?? '';

/**
 * Читает списочный query-параметр.
 *
 * @remarks
 * Поддерживает и повторяющиеся ключи (`?height=a&height=b`), и запись через
 * запятую (`?height=a,b`).
 */
export const readIpaListParam = (params: ParamMap, key: string): readonly string[] => {
  const values = params.getAll(key).flatMap((value) => value.split(','));
  return values.map((value) => value.trim()).filter(Boolean);
};

/** Переключает значение в списке. */
export const toggleIpaValue = (values: readonly string[], value: string): readonly string[] =>
  values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
