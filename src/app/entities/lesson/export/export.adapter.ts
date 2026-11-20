/**
 * LessonAdapter — извлечение и нормализация уроков.
 *
 * @remarks
 * Урок содержит `scenarioIds` — подтягивает Scenarios + их Cards.
 * Adapters живут в `entities/<slice>/export/` — это mapping-слой, допустимый в FSD.
 */

import type { EntityAdapter } from '../../../shared/export/core/entity-adapter';
import type {
  ExtractedEntities,
  NormalizedEntity,
} from '../../../shared/export/core/export-context';
import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import type { Lesson } from '../../course/model';
import type { Scenario } from '../../scenario/model/scenario.types';
import type { Card } from '../../card/model/card.types';

/**
 * Адаптер для извлечения и нормализации уроков.
 */
export const LessonAdapter: EntityAdapter<Lesson> = {
  kind: 'lesson',

  extract(_id: string, allEntities: Record<ExportEntityKind, unknown>): Lesson | Lesson[] {
    const lessons = allEntities['lesson'] as Lesson[];
    return lessons ?? [];
  },

  normalize(entity: Lesson): NormalizedEntity {
    return {
      id: entity.id,
      kind: 'lesson',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    _id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const lessons = allEntities['lesson'] as Lesson[];
    const scenarios = allEntities['scenario'] as Scenario[];
    const cards = allEntities['card'] as Card[];

    // Collect scenario IDs from all lessons
    const lessonScenarioIds = new Set<string>();
    for (const lesson of lessons ?? []) {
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
      lessons: (lessons ?? []).map((lesson) => this.normalize(lesson)),
      programs: [],
      courses: [],
    };
  },
};
