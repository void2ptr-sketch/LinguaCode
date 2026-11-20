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
import { orderEntitiesByIds } from '../../../shared/export/core/entity-ordering';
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
      id: entity.id,
      kind: 'course',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    _id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const courses = (allEntities['course'] as Course[]) ?? [];
    const programs = (allEntities['program'] as Program[]) ?? [];
    const lessons = (allEntities['lesson'] as Lesson[]) ?? [];
    const scenarios = (allEntities['scenario'] as Scenario[]) ?? [];
    const cards = (allEntities['card'] as Card[]) ?? [];

    // ID-массивы задают порядок/приоритет, но не отбрасывают фактически
    // загруженные сущности: bundle может содержать элементы, которых ещё нет
    // в устаревшем `programIds`/`lessonIds`/`scenarioIds`.
    const courseProgramIds = courses.flatMap((course) => course.programIds ?? []);
    const relatedPrograms = orderEntitiesByIds(programs, courseProgramIds);

    const programLessonIds = relatedPrograms.flatMap((program) => program.lessonIds ?? []);
    const relatedLessons = orderEntitiesByIds(lessons, programLessonIds);

    const lessonScenarioIds = relatedLessons.flatMap((lesson) => lesson.scenarioIds ?? []);
    const relatedScenarios = orderEntitiesByIds(scenarios, lessonScenarioIds);

    const scenarioCardIds: string[] = [];
    for (const scenario of relatedScenarios) {
      if (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot') {
        scenarioCardIds.push(...(scenario.cardSource.cardIds ?? []));
      }
    }
    // `criteria`-сценарии не имеют статических cardIds — остальные карточки
    // добавляются хвостом, поэтому ни одна загруженная карточка не теряется.
    const relatedCards = orderEntitiesByIds(cards, scenarioCardIds);

    return {
      cards: relatedCards.map((card) => ({
        id: card.id,
        kind: 'card',
        data: { ...card },
      })),
      scenarios: relatedScenarios.map((scenario) => ({
        id: scenario.id,
        kind: 'scenario',
        data: { ...scenario },
      })),
      lessons: relatedLessons.map((lesson) => ({
        id: lesson.id,
        kind: 'lesson',
        data: { ...lesson },
      })),
      programs: relatedPrograms.map((program) => ({
        id: program.id,
        kind: 'program',
        data: { ...program },
      })),
      courses: courses.map((course) => this.normalize(course)),
    };
  },
};
