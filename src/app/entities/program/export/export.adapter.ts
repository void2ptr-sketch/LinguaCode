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
import {
  orderEntitiesByIds,
  sameEntityId,
  toStringIds,
} from '../../../shared/export/core/entity-ordering';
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
      id: String(entity.id),
      kind: 'program',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const programs = (allEntities['program'] as Program[]) ?? [];
    const lessons = (allEntities['lesson'] as Lesson[]) ?? [];
    const scenarios = (allEntities['scenario'] as Scenario[]) ?? [];
    const cards = (allEntities['card'] as Card[]) ?? [];

    // Root-фильтрация: только выбранная программа и её потомки.
    const rootProgram = programs.find((program) => sameEntityId(program.id, id));
    if (!rootProgram) {
      return { cards: [], scenarios: [], lessons: [], programs: [], courses: [] };
    }

    // `lessonIds` задаёт порядок/приоритет, но не фильтрует фактически
    // загруженные уроки (массив мог устареть).
    const programLessonIds = toStringIds(rootProgram.lessonIds);
    const candidateLessons = lessons.filter(
      (lesson) =>
        (lesson.programId !== undefined && sameEntityId(lesson.programId, rootProgram.id)) ||
        programLessonIds.includes(String(lesson.id)),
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
      programs: [this.normalize(rootProgram)],
      courses: [],
    };
  },
};
