/**
 * Спецификация collectAncestorEntities / ExportAncestorMissingError.
 */

import { describe, expect, it } from 'vitest';

import { collectAncestorEntities, ExportAncestorMissingError } from './ancestor-collector';

const course = {
  id: 'course-1',
  title: 'Курс',
  programIds: ['program-1'],
  programs: [{ id: 'program-1' }],
};

const program = {
  id: 'program-1',
  courseId: 'course-1',
  title: 'Программа',
  lessonIds: ['lesson-1'],
  lessons: [{ id: 'lesson-1' }],
};

const lesson = {
  id: 'lesson-1',
  programId: 'program-1',
  courseId: 'course-1',
  title: 'Урок',
  scenarioIds: ['scenario-1'],
};

const scenario = {
  id: 'scenario-1',
  lessonId: 'lesson-1',
  courseId: 'course-1',
  programId: 'program-1',
  title: 'Сценарий',
  cardSource: { mode: 'fixed', cardIds: ['card-1'] },
};

const card = {
  id: 'card-1',
  scenarioId: 'scenario-1',
  lessonId: 'lesson-1',
  programId: 'program-1',
  courseId: 'course-1',
  title: 'Карточка',
};

function allEntities(): Record<string, readonly unknown[]> {
  return {
    course: [course],
    program: [program],
    lesson: [lesson],
    scenario: [scenario],
    card: [card],
  };
}

describe('collectAncestorEntities', () => {
  it('course root не имеет предков', () => {
    expect(collectAncestorEntities('course', 'course-1', allEntities())).toEqual({});
  });

  it('program root резолвит course и убирает вложенные programs', () => {
    const ancestors = collectAncestorEntities('program', 'program-1', allEntities());

    expect(ancestors.course?.id).toBe('course-1');
    expect(ancestors.course?.data['programs']).toBeUndefined();
    expect(ancestors.program).toBeUndefined();
  });

  it('lesson root резолвит program + course и убирает parent-refs', () => {
    const ancestors = collectAncestorEntities('lesson', 'lesson-1', allEntities());

    expect(ancestors.program?.id).toBe('program-1');
    expect(ancestors.program?.data['courseId']).toBeUndefined();
    expect(ancestors.program?.data['lessons']).toBeUndefined();
    expect(ancestors.course?.id).toBe('course-1');
    expect(ancestors.lesson).toBeUndefined();
  });

  it('scenario root резолвит lesson + program + course и убирает parent-refs', () => {
    const ancestors = collectAncestorEntities('scenario', 'scenario-1', allEntities());

    expect(ancestors.lesson?.id).toBe('lesson-1');
    expect(ancestors.lesson?.data['programId']).toBeUndefined();
    expect(ancestors.lesson?.data['courseId']).toBeUndefined();
    expect(ancestors.program?.data['courseId']).toBeUndefined();
    expect(ancestors.course?.id).toBe('course-1');
    expect(ancestors.scenario).toBeUndefined();
  });

  it('card root резолвит всю цепочку и убирает parent-refs у scenario', () => {
    const ancestors = collectAncestorEntities('card', 'card-1', allEntities());

    expect(ancestors.scenario?.id).toBe('scenario-1');
    expect(ancestors.scenario?.data['lessonId']).toBeUndefined();
    expect(ancestors.scenario?.data['courseId']).toBeUndefined();
    expect(ancestors.scenario?.data['programId']).toBeUndefined();
    expect(ancestors.lesson?.id).toBe('lesson-1');
    expect(ancestors.program?.id).toBe('program-1');
    expect(ancestors.course?.id).toBe('course-1');
  });

  it('использует scope.ancestors как fallback, если parent-ref отсутствует', () => {
    const cardWithoutRefs = { id: 'card-1', title: 'Карточка' };
    const lessonWithoutRefs = { id: 'lesson-1', title: 'Урок' };
    const programWithoutRefs = { id: 'program-1', title: 'Программа' };

    const ancestors = collectAncestorEntities(
      'card',
      'card-1',
      {
        course: [course],
        program: [programWithoutRefs],
        lesson: [lessonWithoutRefs],
        scenario: [scenario],
        card: [cardWithoutRefs],
      },
      {
        kind: 'card',
        id: 'card-1',
        title: 'Карточка',
        ancestors: {
          scenario: { id: 'scenario-1', title: 'Сценарий' },
          lesson: { id: 'lesson-1', title: 'Урок' },
          program: { id: 'program-1', title: 'Программа' },
          course: { id: 'course-1', title: 'Курс' },
        },
      },
    );

    expect(ancestors.scenario?.id).toBe('scenario-1');
    expect(ancestors.lesson?.id).toBe('lesson-1');
    expect(ancestors.program?.id).toBe('program-1');
    expect(ancestors.course?.id).toBe('course-1');
  });

  it('бросает ExportAncestorMissingError с kind/id/rootKind/rootId', () => {
    let error: unknown;
    try {
      collectAncestorEntities('lesson', 'lesson-1', {
        course: [course],
        program: [],
        lesson: [lesson],
        scenario: [],
        card: [],
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(ExportAncestorMissingError);
    const missing = error as ExportAncestorMissingError;
    expect(missing.kind).toBe('program');
    expect(missing.id).toBe('program-1');
    expect(missing.rootKind).toBe('lesson');
    expect(missing.rootId).toBe('lesson-1');
  });
});
