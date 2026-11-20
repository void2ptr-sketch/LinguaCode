/**
 * JSON parsers — парсинг CourseBundle для импорта.
 *
 * @remarks
 * Извлекает плоские записи из v1 (плоские массивы) или v2 (вложенная структура)
 * и возвращает Record<string, T> маппинги по ID сущности.
 *
 * Основано на `course-bundle-import.utils.ts` из `features/course-builder/utils/`.
 */

import type { Card, CardIndexMetaOverride } from '../../../../entities/card/model';
import type { Course, Lesson } from '../../../../entities/course/model';
import type { Program } from '../../../../entities/program/model';
import type { Scenario } from '../../../../entities/scenario/model';
import type {
  CourseBundle,
  CourseBundleTyped,
  CourseBundleV1,
} from '../../../../entities/course/utils/course-bundle.types';

/** Flat entity maps extracted from a CourseBundle. */
export type ExtractedEntities = {
  courses: Record<string, Course>;
  programs: Record<string, Omit<Program, 'courseId'>>;
  lessons: Record<string, Omit<Lesson, 'programId' | 'courseId'>>;
  scenarios: Record<string, Omit<Scenario, 'lessonId' | 'courseId' | 'programId'>>;
  cards: Record<string, Omit<Card, 'courseId' | 'lessonId' | 'scenarioId' | 'programId'>>;
  cardIndexMeta: Record<string, CardIndexMetaOverride>;
};

/** Type guard: v2 bundle (formatVersion === 2). */
function isV2(bundle: CourseBundleTyped): bundle is CourseBundle {
  return bundle.formatVersion === 2;
}

/** Type guard: v1 bundle (formatVersion === 1). */
function isV1(bundle: CourseBundleTyped): bundle is CourseBundleV1 {
  return bundle.formatVersion === 1;
}

// ──────────────────────────────────────────────
// v2 — вложенная структура
// ──────────────────────────────────────────────

/**
 * Извлекает сущности из CourseBundle v2.
 *
 * @param bundle — CourseBundle v2.
 * @returns ExtractedEntities с маппингами по ID.
 */
function extractFromV2(bundle: CourseBundle): ExtractedEntities {
  const courses: Record<string, Course> = { [bundle.course.id]: bundle.course };
  const programs: Record<string, Omit<Program, 'courseId'>> = {};
  const lessons: Record<string, Omit<Lesson, 'programId' | 'courseId'>> = {};
  const scenarios: Record<string, Omit<Scenario, 'lessonId' | 'courseId' | 'programId'>> = {};
  const cards: Record<
    string,
    Omit<Card, 'courseId' | 'lessonId' | 'scenarioId' | 'programId'>
  > = {};
  const cardIndexMeta: Record<string, CardIndexMetaOverride> = {};

  for (const pb of bundle.programs) {
    programs[pb.program.id] = pb.program;

    for (const lb of pb.lessons) {
      lessons[lb.lesson.id] = lb.lesson;

      for (const sb of lb.scenarios) {
        scenarios[sb.scenario.id] = sb.scenario;

        for (const cb of sb.cards) {
          cards[cb.card.id] = cb.card;
          cardIndexMeta[cb.card.id] = cb.meta;
        }
      }
    }
  }

  return { courses, programs, lessons, scenarios, cards, cardIndexMeta };
}

// ──────────────────────────────────────────────
// v1 — плоские массивы
// ──────────────────────────────────────────────

/**
 * Извлекает сущности из CourseBundle v1.
 *
 * @param bundle — CourseBundle v1.
 * @returns ExtractedEntities с маппингами по ID.
 */
function extractFromV1(bundle: CourseBundleV1): ExtractedEntities {
  const courses: Record<string, Course> = {};
  for (const c of bundle.course.courses) {
    courses[c.id] = c;
  }

  const programs: Record<string, Program> = {};
  for (const p of bundle.course.programs) {
    programs[p.id] = p;
  }

  const lessons: Record<string, Lesson> = {};
  for (const l of bundle.course.lessons) {
    lessons[l.id] = l;
  }

  const scenarios: Record<string, Scenario> = {};
  for (const s of bundle.scenarios) {
    scenarios[s.id] = s;
  }

  const cards: Record<string, Card> = {};
  for (const c of bundle.cards) {
    cards[c.id] = c;
  }

  return {
    courses,
    programs,
    lessons,
    scenarios,
    cards,
    cardIndexMeta: bundle.cardIndexMeta,
  };
}

/**
 * Извлекает плоские записи из v1 (плоские массивы) или v2 (вложенная структура).
 *
 * @param bundle — CourseBundle в формате v1 или v2.
 * @returns Map сущностей по ID, или `null` если формат неизвестен.
 */
export function extractEntitiesFromBundle(bundle: CourseBundleTyped): ExtractedEntities | null {
  if (isV2(bundle)) {
    return extractFromV2(bundle);
  }

  if (isV1(bundle)) {
    return extractFromV1(bundle);
  }

  return null;
}

/**
 * Парсит JSON строку в CourseBundleTyped.
 *
 * @param json — JSON строка.
 * @returns CourseBundleTyped или null если парсинг не удался.
 */
export function parseCourseBundle(json: string): CourseBundleTyped | null {
  try {
    const parsed = JSON.parse(json) as CourseBundleTyped;
    // Проверяем что есть formatVersion
    if (!('formatVersion' in parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Парсит File/Blob в CourseBundleTyped.
 *
 * @param file — File или Blob объект.
 * @returns Promise<CourseBundleTyped | null>.
 */
export async function parseCourseBundleFile(file: File | Blob): Promise<CourseBundleTyped | null> {
  try {
    const text = await file.text();
    return parseCourseBundle(text);
  } catch {
    return null;
  }
}
