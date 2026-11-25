/**
 * V5 to Flat Converter — преобразование nested v5-документа в flat-структуру entities.
 *
 * @remarks
 * PDF-генератор работает с flat-структурой (courses[], programs[], lessons[], scenarios[], cards[]).
 * V5-формат использует nested-структуру (course → programs → lessons → scenarios → cards).
 * Этот модуль преобразует v5 в flat для совместимости с существующим PDF-генератором.
 */

import type { CourseBundleV5 } from './v5.types';
import type { Course, Lesson } from '../../../../entities/course/model';
import type { Program } from '../../../../entities/program/model/program.types';
import type { Scenario } from '../../../../entities/scenario/model/scenario.types';
import type { Card } from '../../../../entities/card/model/card.types';

/** Результат конвертации v5 → flat. */
export type V5FlatEntities = {
  courses: Course[];
  programs: Program[];
  lessons: Lesson[];
  scenarios: Scenario[];
  cards: Card[];
};

/**
 * Преобразует v5 nested-документ в flat-структуру entities.
 *
 * @param bundle — CourseBundleV5.
 * @returns V5FlatEntities для PDF-генератора.
 */
export function convertV5ToFlat(bundle: CourseBundleV5): V5FlatEntities {
  const course = bundle.course;
  const programs: Program[] = [];
  const lessons: Lesson[] = [];
  const scenarios: Scenario[] = [];
  const cards: Card[] = [];

  // Курс
  const courses: Course[] = [
    {
      id: course.ref,
      title: course.title,
      description: course.description ?? '',
      languagePair: {
        known: course.languagePair.known,
        learning: course.languagePair.learning,
      },
      published: course.published ?? false,
      slug: course.slug ?? '',
      naturalKey: course.naturalKey ?? '',
      requiredTier: course.requiredTier ?? '',
      visibility: course.visibility ?? '',
      order: course.order ?? 0,
      createdAt: course.createdAt ?? '',
      updatedAt: course.updatedAt ?? '',
      authorId: course.author?.login ?? '',
      authoring: course.authoring
        ? {
            status: course.authoring.status ?? 'materialized',
            ideaUpdatedAt: course.authoring.ideaUpdatedAt ?? '',
            materializedAt: course.authoring.materializedAt ?? '',
            lastError: course.authoring.lastError ?? null,
          }
        : undefined,
    } as unknown as Course,
  ];

  // Программы → Уроки → Сценарии → Карточки
  for (const program of course.programs ?? []) {
    const programEntity: Program = {
      id: program.ref,
      title: program.title,
      description: program.description ?? '',
      courseId: course.ref,
      published: program.published ?? false,
      slug: program.slug ?? '',
      naturalKey: program.naturalKey ?? '',
      requiredTier: program.requiredTier ?? '',
      visibility: program.visibility ?? '',
      order: program.order ?? 0,
      createdAt: program.createdAt ?? '',
      updatedAt: program.updatedAt ?? '',
    } as unknown as Program;
    programs.push(programEntity);

    for (const lesson of program.lessons ?? []) {
      const lessonEntity: Lesson = {
        id: lesson.ref,
        title: lesson.title,
        description: lesson.description ?? '',
        programId: program.ref,
        published: lesson.published ?? false,
        slug: lesson.slug ?? '',
        naturalKey: lesson.naturalKey ?? '',
        requiredTier: lesson.requiredTier ?? '',
        visibility: lesson.visibility ?? '',
        order: lesson.order ?? 0,
        createdAt: lesson.createdAt ?? '',
        updatedAt: lesson.updatedAt ?? '',
        scenarioIds: [],
      } as unknown as Lesson;
      lessons.push(lessonEntity);

      for (const scenario of lesson.scenarios ?? []) {
        const scenarioEntity: Scenario = {
          id: scenario.ref,
          title: scenario.title,
          description: scenario.description ?? '',
          lessonId: lesson.ref,
          published: scenario.published ?? false,
          slug: scenario.slug ?? '',
          naturalKey: scenario.naturalKey ?? '',
          requiredTier: scenario.requiredTier ?? '',
          visibility: scenario.visibility ?? '',
          order: scenario.order ?? 0,
          createdAt: scenario.createdAt ?? '',
          updatedAt: scenario.updatedAt ?? '',
          cardSource: scenario.cardSource as unknown as Scenario['cardSource'],
          cardCount: scenario.cards?.length ?? 0,
        } as unknown as Scenario;
        scenarios.push(scenarioEntity);

        // Карточки из scenario.cards
        for (const card of scenario.cards ?? []) {
          const cardEntity: Card = {
            id: card.ref,
            kind: card.kind as Card['kind'],
            title: card.title,
            slug: card.slug ?? '',
            naturalKey: card.naturalKey ?? '',
            published: card.published ?? false,
            difficulty: card.difficulty ?? '',
            tags: card.tags ?? [],
            meta: card.meta,
            appearance: card.appearance ?? {},
            placeholder: card.placeholder ?? false,
            scenarioId: scenario.ref,
          } as unknown as Card;
          cards.push(cardEntity);
        }
      }
    }
  }

  return {
    courses,
    programs,
    lessons,
    scenarios,
    cards,
  };
}
