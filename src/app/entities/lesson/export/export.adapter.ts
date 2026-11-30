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
import {
  orderEntitiesByIds,
  sameEntityId,
  toStringIds,
} from '../../../shared/export/core/entity-ordering';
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
      id: String(entity.id),
      kind: 'lesson',
      data: { ...entity },
    };
  },

  collectDependencyClosure(
    id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities {
    const lessons = (allEntities['lesson'] as Lesson[]) ?? [];
    const scenarios = (allEntities['scenario'] as Scenario[]) ?? [];
    const cards = (allEntities['card'] as Card[]) ?? [];

    // Root-фильтрация: только выбранный урок и его сценарии/карточки.
    const rootLesson = lessons.find((lesson) => sameEntityId(lesson.id, id));
    if (!rootLesson) {
      return { cards: [], scenarios: [], lessons: [], programs: [], courses: [] };
    }

    // `scenarioIds` задаёт порядок/приоритет, но не фильтрует фактически
    // загруженные сценарии (массив мог устареть).
    const lessonScenarioIds = toStringIds(rootLesson.scenarioIds);
    const candidateScenarios = scenarios.filter(
      (scenario) =>
        (scenario.lessonId !== undefined && sameEntityId(scenario.lessonId, rootLesson.id)) ||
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
      lessons: [this.normalize(rootLesson)],
      programs: [],
      courses: [],
    };
  },
};
