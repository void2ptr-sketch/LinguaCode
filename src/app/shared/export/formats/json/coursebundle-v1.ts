/**
 * Transformer: Normalized entities → CourseBundle v1.
 *
 * @remarks
 * Преобразует извлечённые нормализованные сущности в плоский формат CourseBundle v1
 * для обратной совместимости.
 *
 * V1 формат:
 * - Плоские массивы: courses.courses, courses.programs, courses.lessons, scenarios, cards
 * - cardIndexMeta отдельно
 * - Все cross-entity references сохраняются (courseId, programId, lessonId, scenarioId)
 *
 * @example
 * ```typescript
 * const bundle = transformToV1(entities, { sourceAuthorId: 'local-user' });
 * // → { formatVersion: 1, exportedAt: '...', course: {...}, scenarios: [...], cards: [...] }
 * ```
 */

import type { CourseBundleV1 } from '../../../../entities/course/utils/course-bundle.types';
import type { NormalizedEntity, ExtractedEntities } from '../../core/export-context';
import type { CardIndexMetaOverride } from '../../../../entities/card/model';

/** Нормализованные сущности с приведением к конкретным типам. */
type TypedEntities = ExtractedEntities & {
  courses: NormalizedEntity[];
  programs: NormalizedEntity[];
  lessons: NormalizedEntity[];
  scenarios: NormalizedEntity[];
  cards: NormalizedEntity[];
};

/** Опции трансформации в v1. */
export type TransformToV1Options = {
  /** ID автора экспорта (из localStorage). */
  sourceAuthorId?: string;
};

/**
 * Преобразует извлечённые сущности в CourseBundle v1.
 *
 * @param entities — извлечённые нормализованные сущности из pipeline.
 * @param options — опции трансформации.
 * @returns CourseBundle v1 (плоские массивы).
 */
export function transformToV1(
  entities: TypedEntities,
  options: TransformToV1Options = {},
): CourseBundleV1 {
  const { courses, programs, lessons, scenarios, cards } = entities;
  const { sourceAuthorId } = options;

  // Извлекаем единственный курс
  const courseEntity = courses[0];
  if (!courseEntity) {
    throw new Error('Course is required for v1 export');
  }

  const courseData = courseEntity.data as Record<string, unknown>;

  // Собираем flat arrays — удаляем cross-entity references на каждом уровне
  const courseArray = [courseData as CourseBundleV1['course']['courses'][0]];
  const programsArray = programs.map((p) => {
    const data = p.data as Record<string, unknown>;
    // V1 сохраняет courseId — не удаляем
    return data as CourseBundleV1['course']['programs'][0];
  });
  const lessonsArray = lessons.map((l) => {
    const data = l.data as Record<string, unknown>;
    // V1 сохраняет programId и courseId — не удаляем
    return data as CourseBundleV1['course']['lessons'][0];
  });
  const scenariosArray = scenarios.map((s) => {
    const data = s.data as Record<string, unknown>;
    // V1 сохраняет lessonId, courseId, programId — не удаляем
    return data as CourseBundleV1['scenarios'][0];
  });
  const cardsArray = cards.map((c) => {
    const data = c.data as Record<string, unknown>;
    // V1 сохраняет все cross-entity references — не удаляем
    return data as CourseBundleV1['cards'][0];
  });

  // Собираем cardIndexMeta
  const cardIndexMeta: Record<string, CardIndexMetaOverride> = {};
  for (const card of cards) {
    const data = card.data as Record<string, unknown>;
    const meta = data?.['meta'] as CardIndexMetaOverride | undefined;
    if (meta) {
      cardIndexMeta[card.id] = meta;
    }
  }

  return {
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    sourceAuthorId,
    course: {
      courses: courseArray,
      programs: programsArray,
      lessons: lessonsArray,
    },
    scenarios: scenariosArray,
    cards: cardsArray,
    cardIndexMeta,
  };
}
