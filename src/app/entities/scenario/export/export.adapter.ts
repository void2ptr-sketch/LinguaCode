/**
 * ScenarioAdapter — извлечение и нормализация сценариев.
 *
 * @remarks
 * Сценарий ссылается на Cards через `cardSource`:
 * - `fixed`/`snapshot` — статический список `cardIds`
 * - `criteria` — динамический подбор по критериям (без статических ID)
 *
 * Если хотя бы один сценарий использует `criteria` mode, включаются все карточки.
 * Adapters живут в `entities/<slice>/export/` — это mapping-слой, допустимый в FSD.
 */

import type { EntityAdapter } from '../../../shared/export/core/entity-adapter';
import type {
  ExtractedEntities,
  NormalizedEntity,
} from '../../../shared/export/core/export-context';
import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import type { Scenario } from '../model';
import type { Card } from '../../card/model/card.types';

/**
 * Адаптер для извлечения и нормализации сценариев.
 */
export const ScenarioAdapter: EntityAdapter<Scenario> = {
  kind: 'scenario',

  extract(_id: string, allEntities: Record<ExportEntityKind, unknown>): Scenario | Scenario[] {
    const scenarios = allEntities['scenario'] as Scenario[];
    return scenarios ?? [];
  },

  normalize(entity: Scenario): NormalizedEntity {
    return {
      id: entity.id,
      kind: 'scenario',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    _id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const scenarios = allEntities['scenario'] as Scenario[];
    const cards = allEntities['card'] as Card[];

    // Extract card IDs from all scenarios and detect criteria mode
    const scenarioCardIds = new Set<string>();
    let hasCriteriaMode = false;

    for (const scenario of scenarios ?? []) {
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
      scenarios: (scenarios ?? []).map((scenario) => this.normalize(scenario)),
      lessons: [],
      programs: [],
      courses: [],
    };
  },
};
