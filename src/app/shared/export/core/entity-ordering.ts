/**
 * Утилиты упорядочивания извлечённых сущностей.
 *
 * @remarks
 * `*Ids`-массивы доменных моделей могут быть устаревшими: сущность могла быть
 * создана через GUI и ещё не попасть в массив родителя. Поэтому ID-массивы
 * используются только для приоритета/порядка, но НЕ как жёсткий фильтр —
 * каждая фактически загруженная сущность сохраняется в результате.
 */

/**
 * Упорядочивает сущности по списку ID, сохраняя все элементы.
 *
 * @remarks
 * Сначала идут сущности в порядке `ids` (если они присутствуют в `entities`),
 * затем — все остальные в исходном порядке. Дубликаты по `id` удаляются.
 *
 * @param entities — фактически загруженные сущности.
 * @param ids — предпочтительный порядок ID (может быть устаревшим/неполным).
 * @returns новый массив, содержащий все сущности без дубликатов.
 */
export function orderEntitiesByIds<T extends { id: string | number }>(
  entities: readonly T[] | null | undefined,
  ids: readonly string[] | null | undefined,
): T[] {
  const source = entities ?? [];
  const preferred = ids ?? [];
  if (preferred.length === 0) {
    return dedupeEntitiesById(source);
  }

  const byId = new Map<string, T>();
  for (const entity of source) {
    if (!entity) continue;
    const key = String(entity.id);
    if (!byId.has(key)) byId.set(key, entity);
  }

  const ordered: T[] = [];
  const seen = new Set<string>();
  for (const id of preferred) {
    const key = String(id);
    if (seen.has(key)) continue;
    const entity = byId.get(key);
    if (!entity) continue;
    seen.add(key);
    ordered.push(entity);
  }

  for (const entity of source) {
    if (!entity) continue;
    const key = String(entity.id);
    if (seen.has(key)) continue;
    seen.add(key);
    ordered.push(entity);
  }

  return ordered;
}

/**
 * Удаляет дубликаты сущностей по `id`, сохраняя первое вхождение.
 */
export function dedupeEntitiesById<T extends { id: string | number }>(
  entities: readonly T[] | null | undefined,
): T[] {
  const result: T[] = [];
  const seen = new Set<string>();
  for (const entity of entities ?? []) {
    if (!entity) continue;
    const key = String(entity.id);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(entity);
  }
  return result;
}
