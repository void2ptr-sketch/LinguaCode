/**
 * Спецификация root-фильтрации CardAdapter.
 */

import { describe, expect, it } from 'vitest';

import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import { CardAdapter } from './export.adapter';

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

const cardA = { id: 'card-a', kind: 'flip', title: 'A' };
const cardB = { id: 'card-b', kind: 'flip', title: 'B' };

describe('CardAdapter.collectDependencyClosure', () => {
  it('включает только выбранную карточку', () => {
    const closure = CardAdapter.collectDependencyClosure(
      'card-a',
      makeAll({ card: [cardA, cardB] }),
    );

    expect(ids(closure.cards)).toEqual(['card-a']);
    expect(closure.scenarios).toEqual([]);
    expect(closure.lessons).toEqual([]);
    expect(closure.programs).toEqual([]);
    expect(closure.courses).toEqual([]);
  });

  it('находит корень при числовом backend-ID и строковом id', () => {
    const numericCard = { id: 8, kind: 'flip', title: 'Card' };

    const closure = CardAdapter.collectDependencyClosure('8', makeAll({ card: [numericCard] }));

    expect(ids(closure.cards)).toEqual(['8']);
  });

  it('возвращает пустые коллекции, если корень отсутствует', () => {
    const closure = CardAdapter.collectDependencyClosure('missing', makeAll({ card: [cardA] }));

    expect(closure).toEqual({
      cards: [],
      scenarios: [],
      lessons: [],
      programs: [],
      courses: [],
    });
  });
});
