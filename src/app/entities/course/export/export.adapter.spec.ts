/**
 * Спецификация root-фильтрации CourseAdapter.
 */

import { describe, expect, it } from 'vitest';

import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import { CourseAdapter } from './export.adapter';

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

const courseA = { id: 'course-a', title: 'A', programIds: ['program-a'] };
const courseB = { id: 'course-b', title: 'B', programIds: ['program-b'] };
const programA = { id: 'program-a', courseId: 'course-a', lessonIds: ['lesson-a'], order: 0 };
const programAExtra = { id: 'program-a-extra', courseId: 'course-a', lessonIds: [], order: 1 };
const programB = { id: 'program-b', courseId: 'course-b', lessonIds: ['lesson-b'], order: 0 };
const lessonA = { id: 'lesson-a', programId: 'program-a', scenarioIds: ['scenario-a'] };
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

describe('CourseAdapter.collectDependencyClosure', () => {
  it('включает только выбранный курс и его потомков', () => {
    const closure = CourseAdapter.collectDependencyClosure(
      'course-a',
      makeAll({
        course: [courseA, courseB],
        program: [programA, programAExtra, programB],
        lesson: [lessonA, lessonB],
        scenario: [scenarioA, scenarioB],
        card: [cardA, cardB],
      }),
    );

    expect(ids(closure.courses)).toEqual(['course-a']);
    expect(ids(closure.programs)).toEqual(['program-a', 'program-a-extra']);
    expect(ids(closure.lessons)).toEqual(['lesson-a']);
    expect(ids(closure.scenarios)).toEqual(['scenario-a']);
    expect(ids(closure.cards)).toEqual(['card-a']);
  });

  it('находит корень при числовых backend-ID и строковом id', () => {
    const numericCourse = { id: 4, title: 'Numeric', programIds: [5] };
    const numericProgram = { id: 5, courseId: 4, lessonIds: [6] };
    const numericLesson = { id: 6, programId: 5, scenarioIds: [7] };
    const numericScenario = {
      id: 7,
      lessonId: 6,
      cardSource: { mode: 'fixed', cardIds: [8] },
    };
    const numericCard = { id: 8, kind: 'flip', title: 'Card', scenarioId: 7 };

    const closure = CourseAdapter.collectDependencyClosure(
      '4',
      makeAll({
        course: [numericCourse],
        program: [numericProgram],
        lesson: [numericLesson],
        scenario: [numericScenario],
        card: [numericCard],
      }),
    );

    expect(ids(closure.courses)).toEqual(['4']);
    expect(ids(closure.programs)).toEqual(['5']);
    expect(ids(closure.lessons)).toEqual(['6']);
    expect(ids(closure.scenarios)).toEqual(['7']);
    expect(ids(closure.cards)).toEqual(['8']);
  });

  it('восстанавливает иерархию по обратным ссылкам без явных ID-массивов', () => {
    const courseNoIds = { id: 'course-a', title: 'A', programIds: [] };
    const programNoIds = { id: 'program-a', courseId: 'course-a', lessonIds: [] };
    const lessonNoIds = { id: 'lesson-a', programId: 'program-a', scenarioIds: [] };

    const closure = CourseAdapter.collectDependencyClosure(
      'course-a',
      makeAll({
        course: [courseNoIds],
        program: [programNoIds],
        lesson: [lessonNoIds],
        scenario: [scenarioA],
        card: [cardA],
      }),
    );

    expect(ids(closure.programs)).toEqual(['program-a']);
    expect(ids(closure.lessons)).toEqual(['lesson-a']);
    expect(ids(closure.scenarios)).toEqual(['scenario-a']);
    expect(ids(closure.cards)).toEqual(['card-a']);
  });

  it('возвращает пустые коллекции, если корень отсутствует', () => {
    const closure = CourseAdapter.collectDependencyClosure(
      'missing',
      makeAll({ course: [courseA] }),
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
