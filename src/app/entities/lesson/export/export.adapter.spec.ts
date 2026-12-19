/**
 * Спецификация root-фильтрации LessonAdapter.
 */

import { describe, expect, it } from 'vitest';

import type { ExportEntityKind } from '../../../shared/export/types/export.types';
import type { Lesson } from '../../course/model';
import { LessonAdapter } from './export.adapter';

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

const lessonA = { id: 'lesson-a', programId: 'program-a', scenarioIds: ['scenario-a'] };
const lessonB = { id: 'lesson-b', programId: 'program-a', scenarioIds: ['scenario-b'] };
const scenarioA = {
  id: 'scenario-a',
  lessonId: 'lesson-a',
  cardSource: { mode: 'fixed', cardIds: ['card-a'] },
};
const scenarioAExtra = {
  id: 'scenario-a-extra',
  lessonId: 'lesson-a',
  cardSource: { mode: 'fixed', cardIds: [] },
};
const scenarioB = {
  id: 'scenario-b',
  lessonId: 'lesson-b',
  cardSource: { mode: 'fixed', cardIds: ['card-b'] },
};
const cardA = { id: 'card-a', kind: 'flip', title: 'A', scenarioId: 'scenario-a' };
const cardB = { id: 'card-b', kind: 'flip', title: 'B', scenarioId: 'scenario-b' };

describe('LessonAdapter.collectDependencyClosure', () => {
  it('включает только выбранный урок и его сценарии/карточки', () => {
    const closure = LessonAdapter.collectDependencyClosure(
      'lesson-a',
      makeAll({
        lesson: [lessonA, lessonB],
        scenario: [scenarioA, scenarioAExtra, scenarioB],
        card: [cardA, cardB],
      }),
    );

    expect(ids(closure.lessons)).toEqual(['lesson-a']);
    expect(ids(closure.scenarios)).toEqual(['scenario-a', 'scenario-a-extra']);
    expect(ids(closure.cards)).toEqual(['card-a']);
    expect(closure.programs).toEqual([]);
    expect(closure.courses).toEqual([]);
  });

  it('находит корень при числовых backend-ID и строковом id', () => {
    const numericLesson = { id: 6, programId: 5, scenarioIds: [7] };
    const numericScenario = {
      id: 7,
      lessonId: 6,
      cardSource: { mode: 'fixed', cardIds: [8] },
    };
    const numericCard = { id: 8, kind: 'flip', title: 'Card', scenarioId: 7 };

    const closure = LessonAdapter.collectDependencyClosure(
      '6',
      makeAll({
        lesson: [numericLesson],
        scenario: [numericScenario],
        card: [numericCard],
      }),
    );

    expect(ids(closure.lessons)).toEqual(['6']);
    expect(ids(closure.scenarios)).toEqual(['7']);
    expect(ids(closure.cards)).toEqual(['8']);
  });

  it('восстанавливает сценарии/карточки по обратным ссылкам', () => {
    const lessonNoIds = { id: 'lesson-a', programId: 'program-a', scenarioIds: [] };

    const closure = LessonAdapter.collectDependencyClosure(
      'lesson-a',
      makeAll({
        lesson: [lessonNoIds],
        scenario: [scenarioA],
        card: [cardA],
      }),
    );

    expect(ids(closure.scenarios)).toEqual(['scenario-a']);
    expect(ids(closure.cards)).toEqual(['card-a']);
  });

  it('возвращает пустые коллекции, если корень отсутствует', () => {
    const closure = LessonAdapter.collectDependencyClosure(
      'missing',
      makeAll({ lesson: [lessonA] }),
    );

    expect(closure).toEqual({
      cards: [],
      scenarios: [],
      lessons: [],
      programs: [],
      courses: [],
    });
  });

  it('обрабатывает сценарии с cardSource.mode === "snapshot"', () => {
    const snapshotScenario = {
      id: 'scenario-snapshot',
      lessonId: 'lesson-a',
      cardSource: { mode: 'snapshot' as const, cardIds: ['card-snap'] },
    };
    const snapCard = {
      id: 'card-snap',
      kind: 'flip',
      title: 'Snap',
      scenarioId: 'scenario-snapshot',
    };

    const closure = LessonAdapter.collectDependencyClosure(
      'lesson-a',
      makeAll({
        lesson: [lessonA],
        scenario: [snapshotScenario],
        card: [snapCard],
      }),
    );

    expect(ids(closure.scenarios)).toEqual(['scenario-snapshot']);
    expect(ids(closure.cards)).toEqual(['card-snap']);
  });

  it('обрабатывает сценарии с cardSource.mode === "dynamic"', () => {
    const dynamicScenario = {
      id: 'scenario-dynamic',
      lessonId: 'lesson-a',
      cardSource: { mode: 'dynamic' as const },
    };

    const closure = LessonAdapter.collectDependencyClosure(
      'lesson-a',
      makeAll({
        lesson: [lessonA],
        scenario: [dynamicScenario],
        card: [cardA],
      }),
    );

    expect(ids(closure.scenarios)).toEqual(['scenario-dynamic']);
    // Динамические сценарии не включают карточки из cardSource
    expect(ids(closure.cards)).toEqual([]);
  });

  it('извлекает уроки через extract', () => {
    const result = LessonAdapter.extract('lesson-a', makeAll({ lesson: [lessonA] }));
    expect(Array.isArray(result)).toBe(true);
    const lessons = result as Lesson[];
    expect(lessons.map((l) => l.id)).toContain('lesson-a');
  });

  it('нормализует урок', () => {
    const normalized = LessonAdapter.normalize(lessonA as unknown as Lesson);
    expect(normalized.id).toBe('lesson-a');
    expect(normalized.kind).toBe('lesson');
    expect(normalized.data).toEqual(lessonA);
  });
});
