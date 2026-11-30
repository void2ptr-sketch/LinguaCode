/**
 * Спецификация node-scoped CourseBundle v3 transformer.
 *
 * @remarks
 * Покрывает все пять корней, пересборку авторитетных ID-массивов,
 * `order`/`sourceOrder`, prerequisites → `externalReferences`,
 * criteria/snapshot, shared cards, нормализацию `pinyin`/`tones`
 * и invariant отсутствия dangling-ссылок.
 */

import { describe, expect, it } from 'vitest';

import type { CourseBundleV3 } from '../../../../entities/course/utils/course-bundle.types';
import type {
  ExportAncestors,
  ExtractedEntities,
  NormalizedEntity,
} from '../../core/export-context';
import type { ExportEntityKind } from '../../types';
import { transformToV3 } from './coursebundle-v3';

/** Создаёт NormalizedEntity. */
function entity(
  id: string,
  kind: ExportEntityKind,
  data: Record<string, unknown>,
): NormalizedEntity {
  return { id, kind, data };
}

/** Собирает полную коллекцию извлечённых сущностей. */
function makeEntities(parts: Partial<ExtractedEntities>): ExtractedEntities {
  return {
    cards: [],
    scenarios: [],
    lessons: [],
    programs: [],
    courses: [],
    ...parts,
  };
}

const course = entity('course-1', 'course', {
  id: 'course-1',
  title: 'Курс',
  slug: 'course-zh-a1',
  authorId: 'author-1',
  programIds: ['program-1'],
});

const program = entity('program-1', 'program', {
  id: 'program-1',
  courseId: 'course-1',
  title: 'Программа',
  lessonIds: ['lesson-1'],
  order: 0,
});

const lesson = entity('lesson-1', 'lesson', {
  id: 'lesson-1',
  programId: 'program-1',
  title: 'Урок',
  scenarioIds: ['scenario-1'],
  prerequisiteLessonIds: [],
  order: 0,
});

const scenario = entity('scenario-1', 'scenario', {
  id: 'scenario-1',
  lessonId: 'lesson-1',
  title: 'Сценарий',
  cardSource: { mode: 'fixed', cardIds: ['card-1'] },
  order: 0,
});

const card = entity('card-1', 'card', {
  id: 'card-1',
  kind: 'flip',
  title: 'Карточка',
  meta: { pinyin: 'ni', tones: [3] },
  order: 0,
});

const ancestorCourse = entity('course-1', 'course', {
  id: 'course-1',
  title: 'Курс',
  programIds: ['program-1'],
});

const ancestorProgram = entity('program-1', 'program', {
  id: 'program-1',
  title: 'Программа',
  order: 0,
});

const ancestorLesson = entity('lesson-1', 'lesson', {
  id: 'lesson-1',
  title: 'Урок',
  order: 0,
});

const ancestorScenario = entity('scenario-1', 'scenario', {
  id: 'scenario-1',
  title: 'Сценарий',
  cardSource: { mode: 'fixed', cardIds: ['card-1'] },
  order: 0,
});

function fullEntities(): ExtractedEntities {
  return makeEntities({
    courses: [course],
    programs: [program],
    lessons: [lesson],
    scenarios: [scenario],
    cards: [card],
  });
}

function fullAncestors(): ExportAncestors {
  return {
    course: ancestorCourse,
    program: ancestorProgram,
    lesson: ancestorLesson,
    scenario: ancestorScenario,
  };
}

/** Проверяет, что все авторитетные ID разрешаются в embedded-сущности. */
function expectNoDanglingRefs(bundle: CourseBundleV3): void {
  const allProgramIds = new Set(bundle.programs.map((item) => item.program.id));
  const allLessonIds = new Set(
    bundle.programs.flatMap((item) => item.lessons.map((lessonItem) => lessonItem.lesson.id)),
  );
  const allScenarioIds = new Set(
    bundle.programs.flatMap((item) =>
      item.lessons.flatMap((lessonItem) =>
        lessonItem.scenarios.map((scenarioItem) => scenarioItem.scenario.id),
      ),
    ),
  );
  const allCardIds = new Set(
    bundle.programs.flatMap((item) =>
      item.lessons.flatMap((lessonItem) =>
        lessonItem.scenarios.flatMap((scenarioItem) =>
          scenarioItem.cards.map((cardItem) => cardItem.card.id),
        ),
      ),
    ),
  );
  for (const detached of bundle.detachedCards ?? []) {
    allCardIds.add(detached.card.id);
  }

  expect(bundle.course.programIds.every((id) => allProgramIds.has(id))).toBe(true);

  for (const programBundle of bundle.programs) {
    expect((programBundle.program.lessonIds ?? []).every((id) => allLessonIds.has(id))).toBe(true);
    expect(
      (programBundle.program.prerequisiteProgramIds ?? []).every((id) => allProgramIds.has(id)),
    ).toBe(true);

    for (const lessonBundle of programBundle.lessons) {
      expect((lessonBundle.lesson.scenarioIds ?? []).every((id) => allScenarioIds.has(id))).toBe(
        true,
      );
      expect(
        (lessonBundle.lesson.prerequisiteLessonIds ?? []).every((id) => allLessonIds.has(id)),
      ).toBe(true);

      for (const scenarioBundle of lessonBundle.scenarios) {
        const source = scenarioBundle.scenario.cardSource;
        if (source.mode === 'fixed' || source.mode === 'snapshot') {
          expect(source.cardIds.every((id) => allCardIds.has(id))).toBe(true);
        }
      }
    }
  }
}

describe('transformToV3 — course root', () => {
  it('строит полный курс без предков', () => {
    const bundle = transformToV3(fullEntities(), {}, undefined, 'course', 'course-1');

    expect(bundle.formatVersion).toBe(3);
    expect(bundle.scope.kind).toBe('course');
    expect(bundle.scope.path).toHaveLength(1);
    expect(bundle.scope.ancestors).toEqual([]);
    expect(bundle.root).toEqual({
      kind: 'course',
      id: 'course-1',
      title: 'Курс',
      courseId: 'course-1',
    });
    expect(bundle.course.programIds).toEqual(['program-1']);
    expect(bundle.programs).toHaveLength(1);
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
    expect(bundle.cardIndexMeta['card-1']).toEqual({ pinyin: 'ni', tones: [3] });
    expect(bundle.externalReferences).toEqual([]);
    expectNoDanglingRefs(bundle);
  });

  it('пересобирает programIds и дописывает загруженные, но не указанные программы', () => {
    const programA = entity('program-a', 'program', {
      id: 'program-a',
      courseId: 'course-1',
      title: 'A',
      lessonIds: [],
      order: 5,
    });
    const programB = entity('program-b', 'program', {
      id: 'program-b',
      courseId: 'course-1',
      title: 'B',
      lessonIds: [],
      order: 10,
    });
    const courseWithStaleIds = entity('course-1', 'course', {
      id: 'course-1',
      title: 'Курс',
      programIds: ['program-b'],
    });

    const bundle = transformToV3(
      makeEntities({ courses: [courseWithStaleIds], programs: [programA, programB] }),
      {},
      undefined,
      'course',
      'course-1',
    );

    expect(bundle.course.programIds).toEqual(['program-b', 'program-a']);
    expect(bundle.programs.map((item) => item.program.id)).toEqual(['program-b', 'program-a']);
    expect(bundle.programs[0].order).toBe(0);
    expect(bundle.programs[0].program.order).toBe(0);
    expect(bundle.programs[0].sourceOrder).toBe(10);
    expect(bundle.programs[1].order).toBe(1);
    expect(bundle.programs[1].program.order).toBe(1);
    expect(bundle.programs[1].sourceOrder).toBe(5);
  });

  it('переиндексирует order и сохраняет sourceOrder на всех уровнях', () => {
    const orderedProgram = entity('program-1', 'program', {
      id: 'program-1',
      courseId: 'course-1',
      title: 'Программа',
      lessonIds: ['lesson-1'],
      order: 5,
    });
    const orderedLesson = entity('lesson-1', 'lesson', {
      id: 'lesson-1',
      programId: 'program-1',
      title: 'Урок',
      scenarioIds: ['scenario-1'],
      prerequisiteLessonIds: [],
      order: 6,
    });
    const orderedScenario = entity('scenario-1', 'scenario', {
      id: 'scenario-1',
      lessonId: 'lesson-1',
      title: 'Сценарий',
      cardSource: { mode: 'fixed', cardIds: ['card-1'] },
      order: 7,
    });
    const orderedCard = entity('card-1', 'card', {
      id: 'card-1',
      kind: 'flip',
      title: 'Карточка',
      order: 8,
    });

    const bundle = transformToV3(
      makeEntities({
        courses: [course],
        programs: [orderedProgram],
        lessons: [orderedLesson],
        scenarios: [orderedScenario],
        cards: [orderedCard],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    const programBundle = bundle.programs[0];
    const lessonBundle = programBundle.lessons[0];
    const scenarioBundle = lessonBundle.scenarios[0];
    const cardBundle = scenarioBundle.cards[0];

    expect(programBundle.order).toBe(0);
    expect(programBundle.program.order).toBe(0);
    expect(programBundle.sourceOrder).toBe(5);
    expect(lessonBundle.order).toBe(0);
    expect(lessonBundle.lesson.order).toBe(0);
    expect(lessonBundle.sourceOrder).toBe(6);
    expect(scenarioBundle.order).toBe(0);
    expect(scenarioBundle.scenario.order).toBe(0);
    expect(scenarioBundle.sourceOrder).toBe(7);
    expect(cardBundle.order).toBe(0);
    expect(cardBundle.card.order).toBe(0);
    expect(cardBundle.sourceOrder).toBe(8);
  });

  it('переносит prerequisites вне поддерева в externalReferences', () => {
    const programWithPrereqs = entity('program-1', 'program', {
      id: 'program-1',
      courseId: 'course-1',
      title: 'Программа',
      lessonIds: ['lesson-1'],
      prerequisiteProgramIds: ['program-2', 'program-9'],
      order: 0,
    });
    const program2 = entity('program-2', 'program', {
      id: 'program-2',
      courseId: 'course-1',
      title: 'Программа 2',
      lessonIds: [],
      order: 1,
    });
    const lessonWithPrereqs = entity('lesson-1', 'lesson', {
      id: 'lesson-1',
      programId: 'program-1',
      title: 'Урок',
      scenarioIds: ['scenario-1'],
      prerequisiteLessonIds: ['lesson-2', 'lesson-9'],
      order: 0,
    });
    const lesson2 = entity('lesson-2', 'lesson', {
      id: 'lesson-2',
      programId: 'program-1',
      title: 'Урок 2',
      scenarioIds: [],
      prerequisiteLessonIds: [],
      order: 1,
    });
    const courseWithPrereqs = entity('course-1', 'course', {
      id: 'course-1',
      title: 'Курс',
      programIds: ['program-1', 'program-2'],
    });

    const bundle = transformToV3(
      makeEntities({
        courses: [courseWithPrereqs],
        programs: [programWithPrereqs, program2],
        lessons: [lessonWithPrereqs, lesson2],
        scenarios: [scenario],
        cards: [card],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    expect(bundle.programs[0].program.prerequisiteProgramIds).toEqual(['program-2']);
    expect(bundle.programs[0].lessons[0].lesson.prerequisiteLessonIds).toEqual(['lesson-2']);
    expect(bundle.externalReferences).toEqual(
      expect.arrayContaining([
        {
          kind: 'program',
          id: 'program-9',
          relation: 'prerequisiteProgram',
          fromId: 'program-1',
        },
        {
          kind: 'lesson',
          id: 'lesson-9',
          relation: 'prerequisiteLesson',
          fromId: 'lesson-1',
        },
      ]),
    );
    expectNoDanglingRefs(bundle);
  });

  it('встраивает shared card ровно один раз, сохраняя ID в cardSource второго сценария', () => {
    const scenarioA = entity('scenario-a', 'scenario', {
      id: 'scenario-a',
      lessonId: 'lesson-1',
      title: 'A',
      cardSource: { mode: 'fixed', cardIds: ['card-1'] },
      order: 0,
    });
    const scenarioB = entity('scenario-b', 'scenario', {
      id: 'scenario-b',
      lessonId: 'lesson-1',
      title: 'B',
      cardSource: { mode: 'fixed', cardIds: ['card-1'] },
      order: 1,
    });
    const lessonWithScenarios = entity('lesson-1', 'lesson', {
      id: 'lesson-1',
      programId: 'program-1',
      title: 'Урок',
      scenarioIds: ['scenario-a', 'scenario-b'],
      prerequisiteLessonIds: [],
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({
        courses: [course],
        programs: [program],
        lessons: [lessonWithScenarios],
        scenarios: [scenarioA, scenarioB],
        cards: [card],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    const scenarios = bundle.programs[0].lessons[0].scenarios;
    expect(scenarios[0].cards).toHaveLength(1);
    expect(scenarios[1].cards).toHaveLength(0);
    expect(scenarios[0].scenario.cardSource).toEqual({ mode: 'fixed', cardIds: ['card-1'] });
    expect(scenarios[1].scenario.cardSource).toEqual({ mode: 'fixed', cardIds: ['card-1'] });
    expect(bundle.stats.cards).toBe(1);
    expectNoDanglingRefs(bundle);
  });

  it('переносит карточку из cardSource вне поддерева в externalReferences', () => {
    const scenarioWithMissingCard = entity('scenario-1', 'scenario', {
      id: 'scenario-1',
      lessonId: 'lesson-1',
      title: 'Сценарий',
      cardSource: { mode: 'fixed', cardIds: ['card-1', 'card-missing'] },
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({
        courses: [course],
        programs: [program],
        lessons: [lesson],
        scenarios: [scenarioWithMissingCard],
        cards: [card],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    expect(bundle.programs[0].lessons[0].scenarios[0].scenario.cardSource).toEqual({
      mode: 'fixed',
      cardIds: ['card-1'],
    });
    expect(bundle.externalReferences).toContainEqual({
      kind: 'card',
      id: 'card-missing',
      relation: 'cardUsedByScenario',
      fromId: 'scenario-1',
    });
    expectNoDanglingRefs(bundle);
  });
});

describe('transformToV3 — non-course roots', () => {
  it('program root: course-предок + только root program', () => {
    const bundle = transformToV3(
      makeEntities({
        programs: [program],
        lessons: [lesson],
        scenarios: [scenario],
        cards: [card],
      }),
      { course: ancestorCourse },
      undefined,
      'program',
      'program-1',
    );

    expect(bundle.scope.path.map((entry) => entry.kind)).toEqual(['course', 'program']);
    expect(bundle.scope.ancestors.map((entry) => entry.kind)).toEqual(['course']);
    expect(bundle.course.programIds).toEqual(['program-1']);
    expect(bundle.root.programId).toBe('program-1');
    expect(bundle.programs).toHaveLength(1);
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
    expectNoDanglingRefs(bundle);
  });

  it('lesson root: фильтрует programIds/lessonIds и вкладывает только root lesson', () => {
    const courseWithSiblings = entity('course-1', 'course', {
      id: 'course-1',
      title: 'Курс',
      programIds: ['program-1', 'program-2'],
    });
    const programWithSiblings = entity('program-1', 'program', {
      id: 'program-1',
      title: 'Программа',
      lessonIds: ['lesson-1', 'lesson-2'],
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({ lessons: [lesson], scenarios: [scenario], cards: [card] }),
      { course: courseWithSiblings, program: programWithSiblings },
      undefined,
      'lesson',
      'lesson-1',
    );

    expect(bundle.course.programIds).toEqual(['program-1']);
    expect(bundle.programs[0].program.lessonIds).toEqual(['lesson-1']);
    expect(bundle.programs[0].lessons).toHaveLength(1);
    expect(bundle.programs[0].lessons[0].lesson.id).toBe('lesson-1');
    expect(bundle.scope.path.map((entry) => entry.kind)).toEqual(['course', 'program', 'lesson']);
    expect(bundle.root.lessonId).toBe('lesson-1');
    expectNoDanglingRefs(bundle);
  });

  it('scenario root: фильтрует scenarioIds и сохраняет snapshot-определение', () => {
    const snapshotScenario = entity('scenario-1', 'scenario', {
      id: 'scenario-1',
      lessonId: 'lesson-1',
      title: 'Snapshot',
      cardSource: {
        mode: 'snapshot',
        cardIds: ['card-1'],
        criteria: { query: 'x' },
        limit: 5,
        frozenAt: '2026-01-01T00:00:00.000Z',
      },
      order: 0,
    });
    const lessonWithSiblings = entity('lesson-1', 'lesson', {
      id: 'lesson-1',
      title: 'Урок',
      scenarioIds: ['scenario-1', 'scenario-2'],
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({ scenarios: [snapshotScenario], cards: [card] }),
      {
        course: ancestorCourse,
        program: ancestorProgram,
        lesson: lessonWithSiblings,
      },
      undefined,
      'scenario',
      'scenario-1',
    );

    expect(bundle.programs[0].lessons[0].lesson.scenarioIds).toEqual(['scenario-1']);
    expect(bundle.programs[0].lessons[0].scenarios[0].scenario.cardSource).toEqual({
      mode: 'snapshot',
      cardIds: ['card-1'],
      criteria: { query: 'x' },
      limit: 5,
      frozenAt: '2026-01-01T00:00:00.000Z',
    });
    expect(bundle.root.scenarioId).toBe('scenario-1');
    expectNoDanglingRefs(bundle);
  });

  it('criteria scenario root: ноль статических карточек', () => {
    const criteriaScenario = entity('scenario-1', 'scenario', {
      id: 'scenario-1',
      lessonId: 'lesson-1',
      title: 'Criteria',
      cardSource: { mode: 'criteria', criteria: { query: 'x' }, limit: 5, sort: 'random' },
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({ scenarios: [criteriaScenario] }),
      {
        course: ancestorCourse,
        program: ancestorProgram,
        lesson: ancestorLesson,
      },
      undefined,
      'scenario',
      'scenario-1',
    );

    const scenarioBundle = bundle.programs[0].lessons[0].scenarios[0];
    expect(scenarioBundle.cards).toEqual([]);
    expect(scenarioBundle.scenario.cardSource).toEqual({
      mode: 'criteria',
      criteria: { query: 'x' },
      limit: 5,
      sort: 'random',
    });
    expect(bundle.detachedCards).toBeUndefined();
    expect(bundle.stats.cards).toBe(0);
  });

  it('card root (fixed): вкладывает ровно одну карточку и фильтрует cardIds', () => {
    const bundle = transformToV3(
      makeEntities({ cards: [card] }),
      fullAncestors(),
      undefined,
      'card',
      'card-1',
    );

    const scenarioBundle = bundle.programs[0].lessons[0].scenarios[0];
    expect(scenarioBundle.cards).toHaveLength(1);
    expect(scenarioBundle.cards[0].card.id).toBe('card-1');
    expect(scenarioBundle.scenario.cardSource).toEqual({ mode: 'fixed', cardIds: ['card-1'] });
    expect(bundle.root.scenarioId).toBe('scenario-1');
    expect(bundle.root.detached).toBeUndefined();
    expect(bundle.scope.cardAttachment).toBe('cardSource');
    expect(bundle.detachedCards).toBeUndefined();
    expect(bundle.stats.cards).toBe(1);
    expectNoDanglingRefs(bundle);
  });

  it('card root (criteria): detachedCards + cardSource без изменений', () => {
    const criteriaAncestorScenario = entity('scenario-1', 'scenario', {
      id: 'scenario-1',
      title: 'Criteria',
      cardSource: { mode: 'criteria', criteria: { query: 'x' }, limit: 5 },
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({ cards: [card] }),
      {
        course: ancestorCourse,
        program: ancestorProgram,
        lesson: ancestorLesson,
        scenario: criteriaAncestorScenario,
      },
      undefined,
      'card',
      'card-1',
    );

    const scenarioBundle = bundle.programs[0].lessons[0].scenarios[0];
    expect(scenarioBundle.cards).toEqual([]);
    expect(scenarioBundle.scenario.cardSource).toEqual({
      mode: 'criteria',
      criteria: { query: 'x' },
      limit: 5,
    });
    expect(bundle.detachedCards).toHaveLength(1);
    expect(bundle.detachedCards?.[0].card.id).toBe('card-1');
    expect(bundle.root.detached).toBe(true);
    expect(bundle.scope.cardAttachment).toBe('detached');
    expect(bundle.stats.cards).toBe(1);
    expect(bundle.cardIndexMeta['card-1']).toEqual({ pinyin: 'ni', tones: [3] });
    expectNoDanglingRefs(bundle);
  });
});

describe('transformToV3 — metadata', () => {
  it('нормализует отсутствующие pinyin/tones в null', () => {
    const cardWithoutMeta = entity('card-1', 'card', {
      id: 'card-1',
      kind: 'flip',
      title: 'Без meta',
      meta: { difficulty: 'beginner' },
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({
        courses: [course],
        programs: [program],
        lessons: [lesson],
        scenarios: [scenario],
        cards: [cardWithoutMeta],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    const meta = bundle.programs[0].lessons[0].scenarios[0].cards[0].meta;
    expect(meta).toEqual({ difficulty: 'beginner', pinyin: null, tones: null });
    expect(bundle.cardIndexMeta['card-1']).toEqual({
      difficulty: 'beginner',
      pinyin: null,
      tones: null,
    });
  });

  it('извлекает pinyin/tones из promptLexeme при отсутствии meta', () => {
    const lexemeCard = entity('card-1', 'card', {
      id: 'card-1',
      kind: 'flip',
      title: 'Lexeme',
      promptLexeme: { primary: '好', pinyin: 'hao', tones: [3] },
      order: 0,
    });

    const bundle = transformToV3(
      makeEntities({
        courses: [course],
        programs: [program],
        lessons: [lesson],
        scenarios: [scenario],
        cards: [lexemeCard],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    expect(bundle.cardIndexMeta['card-1']).toEqual({ pinyin: 'hao', tones: [3] });
  });

  it('sourceAuthorId: options переопределяет course.authorId', () => {
    const withOption = transformToV3(fullEntities(), {}, undefined, 'course', 'course-1', {
      sourceAuthorId: 'override',
    });
    const withoutOption = transformToV3(fullEntities(), {}, undefined, 'course', 'course-1');

    expect(withOption.sourceAuthorId).toBe('override');
    expect(withoutOption.sourceAuthorId).toBe('author-1');
  });

  it('course.order сохраняется как есть', () => {
    const orderedCourse = entity('course-1', 'course', {
      id: 'course-1',
      title: 'Курс',
      order: 7,
      programIds: ['program-1'],
    });

    const bundle = transformToV3(
      makeEntities({
        courses: [orderedCourse],
        programs: [program],
        lessons: [lesson],
        scenarios: [scenario],
        cards: [card],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    expect(bundle.course.order).toBe(7);
  });
});

describe('transformToV3 — числовые backend-ID', () => {
  it('находит course-root и пересобирает ID-массивы как строки', () => {
    const numericCourse = {
      id: 4,
      kind: 'course',
      data: { id: 4, title: 'Курс', programIds: [5] },
    } as unknown as NormalizedEntity;
    const numericProgram = {
      id: 5,
      kind: 'program',
      data: { id: 5, courseId: 4, title: 'Программа', lessonIds: [6] },
    } as unknown as NormalizedEntity;
    const numericLesson = {
      id: 6,
      kind: 'lesson',
      data: { id: 6, programId: 5, title: 'Урок', scenarioIds: [7] },
    } as unknown as NormalizedEntity;
    const numericScenario = {
      id: 7,
      kind: 'scenario',
      data: {
        id: 7,
        lessonId: 6,
        title: 'Сценарий',
        cardSource: { mode: 'fixed', cardIds: [8] },
      },
    } as unknown as NormalizedEntity;
    const numericCard = {
      id: 8,
      kind: 'card',
      data: { id: 8, kind: 'flip', title: 'Карточка', scenarioId: 7, order: 0 },
    } as unknown as NormalizedEntity;

    const bundle = transformToV3(
      makeEntities({
        courses: [numericCourse],
        programs: [numericProgram],
        lessons: [numericLesson],
        scenarios: [numericScenario],
        cards: [numericCard],
      }),
      {},
      { kind: 'course', id: '4', title: 'Курс' },
      'course',
      '4',
    );

    expect(bundle.root).toMatchObject({ kind: 'course', id: '4', courseId: '4' });
    expect(bundle.course.id).toBe('4');
    expect(bundle.course.programIds).toEqual(['5']);
    expect(bundle.programs[0].program.id).toBe('5');
    expect(bundle.programs[0].program.lessonIds).toEqual(['6']);
    expect(bundle.programs[0].lessons[0].lesson.id).toBe('6');
    expect(bundle.programs[0].lessons[0].lesson.scenarioIds).toEqual(['7']);
    expect(bundle.programs[0].lessons[0].scenarios[0].scenario.id).toBe('7');
    expect(bundle.programs[0].lessons[0].scenarios[0].cards[0].card.id).toBe('8');
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });
});

describe('transformToV3 — stats соответствуют вложенному payload', () => {
  const cases: {
    kind: ExportEntityKind;
    id: string;
    expected: { programs: number; lessons: number; scenarios: number; cards: number };
  }[] = [
    {
      kind: 'course',
      id: 'course-1',
      expected: { programs: 1, lessons: 1, scenarios: 1, cards: 1 },
    },
    {
      kind: 'program',
      id: 'program-1',
      expected: { programs: 1, lessons: 1, scenarios: 1, cards: 1 },
    },
    {
      kind: 'lesson',
      id: 'lesson-1',
      expected: { programs: 1, lessons: 1, scenarios: 1, cards: 1 },
    },
    {
      kind: 'scenario',
      id: 'scenario-1',
      expected: { programs: 1, lessons: 1, scenarios: 1, cards: 1 },
    },
    { kind: 'card', id: 'card-1', expected: { programs: 1, lessons: 1, scenarios: 1, cards: 1 } },
  ];

  for (const testCase of cases) {
    it(`${testCase.kind}-root: stats = фактические количества`, () => {
      const bundle = transformToV3(
        fullEntities(),
        fullAncestors(),
        { kind: testCase.kind, id: testCase.id, title: 'Root' },
        testCase.kind,
        testCase.id,
      );

      const programs = bundle.programs.length;
      const lessons = bundle.programs.reduce((sum, item) => sum + item.lessons.length, 0);
      const scenarios = bundle.programs.reduce(
        (sum, item) =>
          sum + item.lessons.reduce((lessonSum, lesson) => lessonSum + lesson.scenarios.length, 0),
        0,
      );
      const cards = bundle.programs.reduce(
        (sum, item) =>
          sum +
          item.lessons.reduce(
            (lessonSum, lesson) =>
              lessonSum +
              lesson.scenarios.reduce(
                (cardSum, scenarioItem) => cardSum + scenarioItem.cards.length,
                0,
              ),
            0,
          ),
        0,
      );

      expect(bundle.stats).toEqual({ programs, lessons, scenarios, cards });
      expect(bundle.stats).toEqual(testCase.expected);
    });
  }
});
