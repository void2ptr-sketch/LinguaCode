/**
 * Maps entityType + entityId to a target route.
 *
 * @remarks
 * Used by feedback components to build navigation links from feedback entries.
 * Centralized here so route changes only require updating one place.
 */

/**
 * Entity type for route mapping.
 */
export type EntityTypeForRoute = 'CARD' | 'SCENARIO' | 'LESSON' | 'COURSE' | 'PROGRAM';

/**
 * Route mapping configuration for an entity type.
 */
export type EntityRouteConfig = {
  /** Base route path prefix. */
  route: string;
  /** Label used in UI (e.g., "Карточка"). */
  label: string;
};

/**
 * Entity type → route mapping.
 *
 * @remarks
 * Kept here as a reference. The `buildRoute` function uses this mapping.
 */
const ENTITY_ROUTE_MAP: Record<EntityTypeForRoute, EntityRouteConfig> = {
  CARD: { route: '/learn/card', label: 'Карточка' },
  SCENARIO: { route: '/learn/scenario', label: 'Сценарий' },
  LESSON: { route: '/learn/lesson', label: 'Урок' },
  COURSE: { route: '/learn/course', label: 'Курс' },
  PROGRAM: { route: '/learn/program', label: 'Программа' },
};

/**
 * Builds a target route URL for a given entity type and ID.
 *
 * @param entityType - The entity type (CARD, SCENARIO, LESSON, COURSE, PROGRAM).
 * @param entityId - The entity ID (string or number).
 * @returns The full route URL, or `null` if the entity type is unknown.
 *
 * @example
 * ```ts
 * buildRoute('CARD', '42')      // → '/learn/card/42'
 * buildRoute('COURSE', 'abc')   // → '/learn/course/abc'
 * buildRoute('APP', null)       // → null (app-level feedback has no route)
 * ```
 */
export function buildRoute(entityType: string, entityId: number | string | null): string | null {
  if (!entityId) {
    return null;
  }

  const config = ENTITY_ROUTE_MAP[entityType as EntityTypeForRoute];
  if (!config) {
    return null;
  }

  return `${config.route}/${entityId}`;
}

/**
 * Gets the UI label for an entity type.
 *
 * @param entityType - The entity type.
 * @returns The label, or the entityType itself if unknown.
 */
export function getEntityLabel(entityType: string): string {
  const config = ENTITY_ROUTE_MAP[entityType as EntityTypeForRoute];
  return config?.label ?? entityType;
}
