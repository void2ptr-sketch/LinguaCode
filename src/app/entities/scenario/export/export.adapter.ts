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
import {
  orderEntitiesByIds,
  sameEntityId,
  toStringIds,
} from '../../../shared/export/core/entity-ordering';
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
      id: String(entity.id),
      kind: 'scenario',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const scenarios = (allEntities['scenario'] as Scenario[]) ?? [];
    const cards = (allEntities['card'] as Card[]) ?? [];

    // Root-фильтрация: только выбранный сценарий и его карточки.
    const rootScenario = scenarios.find((scenario) => sameEntityId(scenario.id, id));
    if (!rootScenario) {
      return { cards: [], scenarios: [], lessons: [], programs: [], courses: [] };
    }

    // `cardIds` задаёт порядок/приоритет, но не фильтрует фактически
    // загруженные карточки. `criteria`-сценарии не имеют статических ID
    // и не включают карточки.
    const isCriteria = rootScenario.cardSource.mode === 'criteria';
    const scenarioCardIds =
      rootScenario.cardSource.mode === 'fixed' || rootScenario.cardSource.mode === 'snapshot'
        ? toStringIds(rootScenario.cardSource.cardIds)
        : [];
    const candidateCards = isCriteria
      ? []
      : cards.filter(
          (card) =>
            scenarioCardIds.includes(String(card.id)) ||
            (card.scenarioId !== undefined && sameEntityId(card.scenarioId, rootScenario.id)),
        );
    const relatedCards = orderEntitiesByIds(candidateCards, scenarioCardIds);

    return {
      cards: relatedCards.map((card) => ({
        id: String(card.id),
        kind: 'card',
        data: { ...card },
      })),
      scenarios: [this.normalize(rootScenario)],
      lessons: [],
      programs: [],
      courses: [],
    };
  },
};
