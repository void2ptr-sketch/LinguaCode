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
    const programs = allEntities['program'] as Program[];
    const lessons = allEntities['lesson'] as Lesson[];
    const scenarios = allEntities['scenario'] as Scenario[];
    const cards = allEntities['card'] as Card[];

    // Collect lesson IDs from all programs
    const programLessonIds = new Set<string>();
    for (const program of programs ?? []) {
      for (const lessonId of program.lessonIds ?? []) {
        programLessonIds.add(lessonId);
      }
    }

    // Filter lessons by extracted IDs
    const relatedLessons =
      programLessonIds.size > 0
        ? (lessons ?? []).filter((l) => programLessonIds.has(l.id))
        : (lessons ?? []);

    // Collect scenario IDs from related lessons
    const lessonScenarioIds = new Set<string>();
    for (const lesson of relatedLessons) {
      for (const scenarioId of lesson.scenarioIds ?? []) {
        lessonScenarioIds.add(scenarioId);
      }
    }

    // Filter scenarios by extracted IDs
    const relatedScenarios =
      lessonScenarioIds.size > 0
        ? (scenarios ?? []).filter((s) => lessonScenarioIds.has(s.id))
        : (scenarios ?? []);

    // Extract card IDs from related scenarios and detect criteria mode
    const scenarioCardIds = new Set<string>();
    let hasCriteriaMode = false;

    for (const scenario of relatedScenarios) {
      if (scenario.cardSource.mode === 'criteria') {
        hasCriteriaMode = true;
      } else if (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot') {
        const cardIds = scenario.cardSource.cardIds;
        if (cardIds) {
          for (const cardId of cardIds) {
            scenarioCardIds.add(cardId);
          }
        }
      }
    }

    // If any scenario uses criteria mode, include all cards
    const relatedCards = hasCriteriaMode
      ? (cards ?? [])
      : scenarioCardIds.size > 0
        ? (cards ?? []).filter((card) => scenarioCardIds.has(card.id))
        : (cards ?? []);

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
      programs: (programs ?? []).map((program) => this.normalize(program)),
      courses: [],
    };
  },
};
