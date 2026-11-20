/**
 * ProgramAdapter — извлечение и нормализация программ.
 *
 * @remarks
 * Программа содержит `lessonIds` — подтягивает Lessons → Scenarios → Cards.
 * Adapters живут в `entities/<slice>/export/` — это mapping-слой, допустимый в FSD.
 */

import type { EntityAdapter } from '../../../shared/export/core/entity-adapter';
import type {
  ExtractedEntities,
  NormalizedEntity,
} from '../../../shared/export/core/export-context';
import { orderEntitiesByIds } from '../../../shared/export/core/entity-ordering';
import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import type { Program } from '../model';
import type { Lesson } from '../../course/model/lesson.types';
import type { Scenario } from '../../scenario/model/scenario.types';
import type { Card } from '../../card/model/card.types';

/**
 * Адаптер для извлечения и нормализации программ.
 */
export const ProgramAdapter: EntityAdapter<Program> = {
  kind: 'program',

  extract(_id: string, allEntities: Record<ExportEntityKind, unknown>): Program | Program[] {
    const programs = allEntities['program'] as Program[];
    return programs ?? [];
  },

  normalize(entity: Program): NormalizedEntity {
    return {
      id: entity.id,
      kind: 'program',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    _id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const programs = (allEntities['program'] as Program[]) ?? [];
    const lessons = (allEntities['lesson'] as Lesson[]) ?? [];
    const scenarios = (allEntities['scenario'] as Scenario[]) ?? [];
    const cards = (allEntities['card'] as Card[]) ?? [];

    // `lessonIds` задаёт порядок/приоритет, но не фильтрует фактически
    // загруженные уроки (массив мог устареть).
    const programLessonIds = programs.flatMap((program) => program.lessonIds ?? []);
    const relatedLessons = orderEntitiesByIds(lessons, programLessonIds);

    const lessonScenarioIds = relatedLessons.flatMap((lesson) => lesson.scenarioIds ?? []);
    const relatedScenarios = orderEntitiesByIds(scenarios, lessonScenarioIds);

    const scenarioCardIds: string[] = [];
    for (const scenario of relatedScenarios) {
      if (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot') {
        scenarioCardIds.push(...(scenario.cardSource.cardIds ?? []));
      }
    }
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
      programs: programs.map((program) => this.normalize(program)),
      courses: [],
    };
  },
};
