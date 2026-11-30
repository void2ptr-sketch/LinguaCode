/**
 * Спецификация root-фильтрации ScenarioAdapter.
 */

import { describe, expect, it } from 'vitest';

import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import { ScenarioAdapter } from './export.adapter';

type AllEntities = Record<ExportEntityKind, unknown>;

function makeAll(parts: Partial<Record<ExportEntityKind, unknown[]>>): AllEntities {
  return {
    course: [],
    program: [],
    lesson: [],
    scenario: [],
    card: [],
    ...parts,
  };
}

function ids(list: readonly { id: string }[]): string[] {
  return list.map((item) => item.id);
}

const scenarioA = {
  id: 'scenario-a',
  lessonId: 'lesson-a',
  cardSource: { mode: 'fixed', cardIds: ['card-a'] },
};
const scenarioB = {
  id: 'scenario-b',
  lessonId: 'lesson-a',
  cardSource: { mode: 'fixed', cardIds: ['card-b'] },
};
const cardA = { id: 'card-a', kind: 'flip', title: 'A', scenarioId: 'scenario-a' };
const cardAExtra = { id: 'card-a-extra', kind: 'flip', title: 'A extra', scenarioId: 'scenario-a' };
const cardB = { id: 'card-b', kind: 'flip', title: 'B', scenarioId: 'scenario-b' };

describe('ScenarioAdapter.collectDependencyClosure', () => {
  it('включает только выбранный сценарий и его карточки', () => {
    const closure = ScenarioAdapter.collectDependencyClosure(
      'scenario-a',
      makeAll({
        scenario: [scenarioA, scenarioB],
        card: [cardA, cardAExtra, cardB],
      }),
    );

    expect(ids(closure.scenarios)).toEqual(['scenario-a']);
    expect(ids(closure.cards)).toEqual(['card-a', 'card-a-extra']);
    expect(closure.lessons).toEqual([]);
    expect(closure.programs).toEqual([]);
    expect(closure.courses).toEqual([]);
  });

  it('fixed без cardIds: карточки находятся по card.scenarioId', () => {
    const scenarioNoIds = {
      id: 'scenario-a',
      lessonId: 'lesson-a',
      cardSource: { mode: 'fixed' },
    };

    const closure = ScenarioAdapter.collectDependencyClosure(
      'scenario-a',
      makeAll({ scenario: [scenarioNoIds], card: [cardA, cardB] }),
    );

    expect(ids(closure.scenarios)).toEqual(['scenario-a']);
    expect(ids(closure.cards)).toEqual(['card-a']);
  });

  it('criteria-сценарий не включает статических карточек', () => {
    const criteria = {
      id: 'scenario-criteria',
      lessonId: 'lesson-a',
      cardSource: { mode: 'criteria', criteria: { query: 'x' } },
    };
    const closure = ScenarioAdapter.collectDependencyClosure(
      'scenario-criteria',
      makeAll({ scenario: [criteria], card: [cardA] }),
    );

    expect(ids(closure.scenarios)).toEqual(['scenario-criteria']);
    expect(closure.cards).toEqual([]);
  });

  it('находит корень при числовых backend-ID и строковом id', () => {
    const numericScenario = {
      id: 7,
      lessonId: 6,
      cardSource: { mode: 'fixed', cardIds: [8] },
    };
    const numericCard = { id: 8, kind: 'flip', title: 'Card', scenarioId: 7 };

    const closure = ScenarioAdapter.collectDependencyClosure(
      '7',
      makeAll({ scenario: [numericScenario], card: [numericCard] }),
    );

    expect(ids(closure.scenarios)).toEqual(['7']);
    expect(ids(closure.cards)).toEqual(['8']);
  });

  it('возвращает пустые коллекции, если корень отсутствует', () => {
    const closure = ScenarioAdapter.collectDependencyClosure(
      'missing',
      makeAll({ scenario: [scenarioA] }),
    );

    expect(closure).toEqual({
      cards: [],
      scenarios: [],
      lessons: [],
      programs: [],
      courses: [],
    });
  });
});
