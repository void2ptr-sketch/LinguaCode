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
  CourseBundleV4,
} from '../../../../entities/course/utils/course-bundle.types';
import {
  createDeterministicV4IdFactory,
  importCourseBundleV4,
} from '../../../../entities/course/utils/course-bundle-v4-import';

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

/** Type guard: v4 bundle (formatVersion === 4). */
function isV4(bundle: CourseBundleTyped): bundle is CourseBundleV4 {
  return bundle.formatVersion === 4;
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
// v4 — ID-less вложенное дерево
// ──────────────────────────────────────────────

/**
 * Извлекает сущности из CourseBundle v4.
 *
 * @remarks
 * Разворачивает дерево в плоские мапы и генерирует локальные ID
 * (`crypto.randomUUID()`), потому что в файле ID нет.
 *
 * @param bundle — CourseBundle v4.
 * @returns ExtractedEntities с маппингами по локальным ID.
 */
function extractFromV4(bundle: CourseBundleV4): ExtractedEntities {
  const result = importCourseBundleV4(bundle, {
    generateId: createDeterministicV4IdFactory(bundle),
  });

  const courses: Record<string, Course> = {};
  for (const course of result.courses) {
    courses[course.id] = course;
  }

  const programs: Record<string, Omit<Program, 'courseId'>> = {};
  for (const program of result.programs) {
    programs[program.id] = program;
  }

  const lessons: Record<string, Omit<Lesson, 'programId' | 'courseId'>> = {};
  for (const lesson of result.lessons) {
    lessons[lesson.id] = lesson;
  }

  const scenarios: Record<string, Omit<Scenario, 'lessonId' | 'courseId' | 'programId'>> = {};
  for (const scenario of result.scenarios) {
    scenarios[scenario.id] = scenario;
  }

  const cards: Record<
    string,
    Omit<Card, 'courseId' | 'lessonId' | 'scenarioId' | 'programId'>
  > = {};
  for (const card of result.cards) {
    cards[card.id] = card;
  }

  return {
    courses,
    programs,
    lessons,
    scenarios,
    cards,
    cardIndexMeta: result.cardIndexMeta,
  };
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
  if (isV4(bundle)) {
    return extractFromV4(bundle);
  }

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
    // Проверяем, что формат известен (v1/v2/v3/v4).
    if (!('formatVersion' in parsed)) {
      return null;
    }
    const version = (parsed as { formatVersion?: unknown }).formatVersion;
    if (version !== 1 && version !== 2 && version !== 3 && version !== 4) {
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
