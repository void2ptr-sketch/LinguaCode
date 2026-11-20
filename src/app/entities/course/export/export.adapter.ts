/**
 * CourseAdapter — извлечение и нормализация курсов.
 *
 * @remarks
 * Курс содержит `programIds` — рекурсивно подтягивает Programs → Lessons → Scenarios → Cards.
 * Adapters живут в `entities/<slice>/export/` — это mapping-слой, допустимый в FSD.
 */

import type { EntityAdapter } from '../../../shared/export/core/entity-adapter';
import type {
  ExtractedEntities,
  NormalizedEntity,
} from '../../../shared/export/core/export-context';
import {
  orderEntitiesByIds,
  sameEntityId,
  toStringIds,
} from '../../../shared/export/core/entity-ordering';
import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import type { Course, Lesson, Program } from '../model';
import type { Scenario } from '../../scenario/model/scenario.types';
import type { Card } from '../../card/model/card.types';

/**
 * Адаптер для извлечения и нормализации курсов.
 */
export const CourseAdapter: EntityAdapter<Course> = {
  kind: 'course',

  extract(_id: string, allEntities: Record<ExportEntityKind, unknown>): Course | Course[] {
    const courses = allEntities['course'] as Course[];
    return courses ?? [];
  },

  normalize(entity: Course): NormalizedEntity {
    return {
      id: String(entity.id),
      kind: 'course',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const courses = (allEntities['course'] as Course[]) ?? [];
    const programs = (allEntities['program'] as Program[]) ?? [];
    const lessons = (allEntities['lesson'] as Lesson[]) ?? [];
    const scenarios = (allEntities['scenario'] as Scenario[]) ?? [];
    const cards = (allEntities['card'] as Card[]) ?? [];

    // Root-фильтрация: адаптер обязан учитывать `id`, даже если в
    // `allEntities` лежит полный каталог. Backend bundle отдаёт числовые
    // int64-ID, а explorer/scope — строки, поэтому сравниваем через String.
    const rootCourse = courses.find((course) => sameEntityId(course.id, id));
    if (!rootCourse) {
      return { cards: [], scenarios: [], lessons: [], programs: [], courses: [] };
    }

    // ID-массивы задают порядок/приоритет, но не отбрасывают фактически
    // загруженные сущности: bundle может содержать элементы, которых ещё нет
    // в устаревшем `programIds`/`lessonIds`/`scenarioIds`.
    const courseProgramIds = toStringIds(rootCourse.programIds);
    const candidatePrograms = programs.filter(
      (program) =>
        courseProgramIds.includes(String(program.id)) ||
        !program.courseId ||
        sameEntityId(program.courseId, rootCourse.id),
    );
    const relatedPrograms = orderEntitiesByIds(candidatePrograms, courseProgramIds);
    const programIdSet = new Set(relatedPrograms.map((program) => String(program.id)));

    const programLessonIds = relatedPrograms.flatMap((program) => toStringIds(program.lessonIds));
    const candidateLessons = lessons.filter(
      (lesson) =>
        programIdSet.has(String(lesson.programId)) || programLessonIds.includes(String(lesson.id)),
    );
    const relatedLessons = orderEntitiesByIds(candidateLessons, programLessonIds);
    const lessonIdSet = new Set(relatedLessons.map((lesson) => String(lesson.id)));

    const lessonScenarioIds = relatedLessons.flatMap((lesson) => toStringIds(lesson.scenarioIds));
    const candidateScenarios = scenarios.filter(
      (scenario) =>
        (scenario.lessonId !== undefined && lessonIdSet.has(String(scenario.lessonId))) ||
        lessonScenarioIds.includes(String(scenario.id)),
    );
    const relatedScenarios = orderEntitiesByIds(candidateScenarios, lessonScenarioIds);
    const scenarioIdSet = new Set(relatedScenarios.map((scenario) => String(scenario.id)));

    const scenarioCardIds: string[] = [];
    for (const scenario of relatedScenarios) {
      if (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot') {
        scenarioCardIds.push(...toStringIds(scenario.cardSource.cardIds));
      }
    }
    // `criteria`-сценарии не имеют статических cardIds — остальные карточки
    // добавляются хвостом, поэтому ни одна загруженная карточка не теряется.
    const candidateCards = cards.filter(
      (card) =>
        (card.scenarioId !== undefined && scenarioIdSet.has(String(card.scenarioId))) ||
        scenarioCardIds.includes(String(card.id)),
    );
    const relatedCards = orderEntitiesByIds(candidateCards, scenarioCardIds);

    return {
      cards: relatedCards.map((card) => ({
        id: String(card.id),
        kind: 'card',
        data: { ...card },
      })),
      scenarios: relatedScenarios.map((scenario) => ({
        id: String(scenario.id),
        kind: 'scenario',
        data: { ...scenario },
      })),
      lessons: relatedLessons.map((lesson) => ({
        id: String(lesson.id),
        kind: 'lesson',
        data: { ...lesson },
      })),
      programs: relatedPrograms.map((program) => ({
        id: String(program.id),
        kind: 'program',
        data: { ...program },
      })),
      courses: [this.normalize(rootCourse)],
    };
  },
};
