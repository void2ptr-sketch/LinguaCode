/**
 * Спецификация root-фильтрации ProgramAdapter.
 */

import { describe, expect, it } from 'vitest';

import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import { ProgramAdapter } from './export.adapter';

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

const programA = { id: 'program-a', courseId: 'course-a', lessonIds: ['lesson-a'], order: 0 };
const programB = { id: 'program-b', courseId: 'course-a', lessonIds: ['lesson-b'], order: 1 };
const lessonA = { id: 'lesson-a', programId: 'program-a', scenarioIds: ['scenario-a'] };
const lessonAExtra = { id: 'lesson-a-extra', programId: 'program-a', scenarioIds: [] };
const lessonB = { id: 'lesson-b', programId: 'program-b', scenarioIds: ['scenario-b'] };
const scenarioA = {
  id: 'scenario-a',
  lessonId: 'lesson-a',
  cardSource: { mode: 'fixed', cardIds: ['card-a'] },
};
const scenarioB = {
  id: 'scenario-b',
  lessonId: 'lesson-b',
  cardSource: { mode: 'fixed', cardIds: ['card-b'] },
};
const cardA = { id: 'card-a', kind: 'flip', title: 'A', scenarioId: 'scenario-a' };
const cardB = { id: 'card-b', kind: 'flip', title: 'B', scenarioId: 'scenario-b' };

describe('ProgramAdapter.collectDependencyClosure', () => {
  it('включает только выбранную программу и её потомков', () => {
    const closure = ProgramAdapter.collectDependencyClosure(
      'program-a',
      makeAll({
        program: [programA, programB],
        lesson: [lessonA, lessonAExtra, lessonB],
        scenario: [scenarioA, scenarioB],
        card: [cardA, cardB],
      }),
    );

    expect(ids(closure.programs)).toEqual(['program-a']);
    expect(ids(closure.lessons)).toEqual(['lesson-a', 'lesson-a-extra']);
    expect(ids(closure.scenarios)).toEqual(['scenario-a']);
    expect(ids(closure.cards)).toEqual(['card-a']);
    expect(closure.courses).toEqual([]);
  });

  it('находит корень при числовых backend-ID и строковом id', () => {
    const numericProgram = { id: 5, courseId: 4, lessonIds: [6], order: 0 };
    const numericLesson = { id: 6, programId: 5, scenarioIds: [7] };
    const numericScenario = {
      id: 7,
      lessonId: 6,
      cardSource: { mode: 'fixed', cardIds: [8] },
    };
    const numericCard = { id: 8, kind: 'flip', title: 'Card', scenarioId: 7 };

    const closure = ProgramAdapter.collectDependencyClosure(
      '5',
      makeAll({
        program: [numericProgram],
        lesson: [numericLesson],
        scenario: [numericScenario],
        card: [numericCard],
      }),
    );

    expect(ids(closure.programs)).toEqual(['5']);
    expect(ids(closure.lessons)).toEqual(['6']);
    expect(ids(closure.scenarios)).toEqual(['7']);
    expect(ids(closure.cards)).toEqual(['8']);
  });

  it('восстанавливает уроки/сценарии/карточки по обратным ссылкам', () => {
    const programNoIds = { id: 'program-a', courseId: 'course-a', lessonIds: [], order: 0 };
    const lessonNoIds = { id: 'lesson-a', programId: 'program-a', scenarioIds: [] };

    const closure = ProgramAdapter.collectDependencyClosure(
      'program-a',
      makeAll({
        program: [programNoIds],
        lesson: [lessonNoIds],
        scenario: [scenarioA],
        card: [cardA],
      }),
    );

    expect(ids(closure.lessons)).toEqual(['lesson-a']);
    expect(ids(closure.scenarios)).toEqual(['scenario-a']);
    expect(ids(closure.cards)).toEqual(['card-a']);
  });

  it('возвращает пустые коллекции, если корень отсутствует', () => {
    const closure = ProgramAdapter.collectDependencyClosure(
      'missing',
      makeAll({ program: [programA] }),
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
