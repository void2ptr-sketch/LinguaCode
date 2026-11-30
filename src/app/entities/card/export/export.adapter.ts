/**
 * CardAdapter — извлечение и нормализация карточек.
 *
 * @remarks
 * Cards не зависят от других сущностей — это листовые ноды иерархии.
 * Adapters живут в `entities/<slice>/export/` — это mapping-слой, допустимый в FSD.
 */

import type { EntityAdapter } from '../../../shared/export/core/entity-adapter';
import type {
  ExtractedEntities,
  NormalizedEntity,
} from '../../../shared/export/core/export-context';
import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import { sameEntityId } from '../../../shared/export/core/entity-ordering';
import type { Card } from '../model';

/**
 * Адаптер для извлечения и нормализации карточек.
 */
export const CardAdapter: EntityAdapter<Card> = {
  kind: 'card',

  extract(_id: string, allEntities: Record<ExportEntityKind, unknown>): Card | Card[] {
    const cards = allEntities['card'] as Card[];
    return cards ?? [];
  },

  normalize(entity: Card): NormalizedEntity {
    return {
      id: String(entity.id),
      kind: 'card',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const cards = (allEntities['card'] as Card[]) ?? [];
    const rootCard = cards.find((card) => sameEntityId(card.id, id));

    if (!rootCard) {
      return { cards: [], scenarios: [], lessons: [], programs: [], courses: [] };
    }

    return {
      cards: [this.normalize(rootCard)],
      scenarios: [],
      lessons: [],
      programs: [],
      courses: [],
    };
  },
};
