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
 * затем — все остальные. Дубликаты по `id` удаляются.
 *
 * Порядок «остальных» (детей, найденных только по обратной ссылке):
 * 1. числовой `entity.order`, если он есть хотя бы у одного;
 * 2. исходный индекс в загруженной коллекции (стабильный tiebreaker).
 *
 * Это делает результат детерминированным независимо от порядка ответа API.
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

  const extras: { entity: T; index: number; order: number | undefined }[] = [];
  source.forEach((entity, index) => {
    if (!entity) return;
    const key = String(entity.id);
    if (seen.has(key)) return;
    seen.add(key);
    extras.push({ entity, index, order: readEntityOrder(entity) });
  });

  const hasExplicitOrder = extras.some((item) => item.order !== undefined);
  if (hasExplicitOrder) {
    extras.sort((left, right) => {
      const leftOrder = left.order ?? Number.POSITIVE_INFINITY;
      const rightOrder = right.order ?? Number.POSITIVE_INFINITY;
      if (leftOrder !== rightOrder) return leftOrder - rightOrder;
      return left.index - right.index;
    });
  }

  for (const item of extras) {
    ordered.push(item.entity);
  }

  return ordered;
}

/** Возвращает числовой `order` сущности (если он задан). */
function readEntityOrder(entity: unknown): number | undefined {
  if (!entity || typeof entity !== 'object') return undefined;
  const value = (entity as { order?: unknown }).order;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Сравнивает идентификаторы сущностей без учёта типа.
 *
 * @remarks
 * Backend отдаёт `int64` (`4`), а frontend-дерево/`scope` — строки (`'4'`).
 * Строгое `===` теряет такие сущности при root-фильтрации и разрешении
 * предков, поэтому все сравнения ID идут через `String(...)`.
 */
export function sameEntityId(left: unknown, right: unknown): boolean {
  return String(left) === String(right);
}

/**
 * Приводит список ID к строкам.
 *
 * @remarks
 * Backend может вернуть `programIds`/`lessonIds`/`scenarioIds`/`cardIds`
 * как массив чисел, JSON-строку (`"[1,2]"`) или comma-separated строку
 * (`"1,2"`); frontend-контракт ожидает массив строк. Все варианты
 * нормализуются к массиву строк, чтобы ID-массивы не «терялись» молча.
 */
export function toStringIds(ids: unknown): string[] {
  if (Array.isArray(ids)) {
    return ids.filter((id) => id !== null && id !== undefined).map((id) => String(id));
  }

  if (typeof ids === 'string') {
    const trimmed = ids.trim();
    if (trimmed.length === 0) return [];

    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.filter((id) => id !== null && id !== undefined).map((id) => String(id));
        }
      } catch {
        // Не JSON — обрабатываем как comma-separated список ниже.
      }
    }

    return trimmed
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0);
  }

  return [];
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
