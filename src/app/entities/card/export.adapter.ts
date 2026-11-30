/**
 * Entity Adapter для карточек.
 *
 * @remarks
 * Card не зависит от других сущностей — только извлечение и нормализация.
 * Замыкание зависимостей пусто (карточки — листья иерархии).
 */

import type { Card } from './model/card.types';
import type { ExportEntityKind } from '../../shared/export/types';
import type { EntityAdapter } from '../../shared/export/core/entity-adapter';
import type { ExtractedEntities, NormalizedEntity } from '../../shared/export/core/export-context';

/** Kind карточки для export-адаптера. */
const KIND: ExportEntityKind = 'card';

/**
 * Нормализует карточку в единый формат для экспорта.
 */
function normalizeCard(card: Card): NormalizedEntity {
  const record = card as Record<string, unknown>;
  return {
    id: card.id,
    kind: card.kind as ExportEntityKind,
    data: {
      ...card,
      // Сохраняем все поля карточки для сериализации
      promptKnown: 'promptKnown' in card ? record['promptKnown'] : null,
      optionsLearning: 'optionsLearning' in card ? record['optionsLearning'] : null,
      optionsKnown: 'optionsKnown' in card ? record['optionsKnown'] : null,
      correctIndex: 'correctIndex' in card ? record['correctIndex'] : null,
      pairs: 'pairs' in card ? record['pairs'] : null,
      symbols: 'symbols' in card ? record['symbols'] : null,
      toneOptions: 'toneOptions' in card ? record['toneOptions'] : null,
      acceptedAnswersLearning:
        'acceptedAnswersLearning' in card ? record['acceptedAnswersLearning'] : null,
      acceptedAnswersKnown: 'acceptedAnswersKnown' in card ? record['acceptedAnswersKnown'] : null,
      referenceHintKnown: 'referenceHintKnown' in card ? record['referenceHintKnown'] : null,
      meaningKnown: 'meaningKnown' in card ? record['meaningKnown'] : null,
      syllableBase: 'syllableBase' in card ? record['syllableBase'] : null,
      front: 'front' in card ? record['front'] : null,
      back: 'back' in card ? record['back'] : null,
      caption: 'caption' in card ? record['caption'] : null,
      prompt: 'prompt' in card ? record['prompt'] : null,
      code: 'code' in card ? record['code'] : null,
      outputOptions: 'outputOptions' in card ? record['outputOptions'] : null,
      correctAnswer: 'correctAnswer' in card ? record['correctAnswer'] : null,
    },
  };
}

/**
 * Adapter для карточек.
 *
 * @remarks
 * CardAdapter извлекает карточки по ID и нормализует их.
 * Замыкание зависимостей пусто — карточки не зависят от других сущностей.
 */
export const CardAdapter: EntityAdapter<Card> = {
  kind: KIND,

  /**
   * Извлекает карточку(и) по ID.
   */
  extract(id: string, allEntities: Record<ExportEntityKind, unknown>): Card | Card[] {
    const cards = (allEntities.card as Card[]) ?? [];
    const found = cards.filter((c) => c.id === id);
    return found.length === 1 ? found[0] : found;
  },

  /**
   * Нормализует карточку в единый формат.
   */
  normalize(entity: Card): NormalizedEntity {
    return normalizeCard(entity);
  },

  /**
   * Замыкание зависимостей для карточки пусто.
   * Карточки — листья иерархии.
   */
  collectDependencyClosure(
    _id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const cards = (allEntities.card as Card[]) ?? [];
    return {
      cards: cards.map(normalizeCard),
      scenarios: [],
      lessons: [],
      programs: [],
      courses: [],
    };
  },
};
