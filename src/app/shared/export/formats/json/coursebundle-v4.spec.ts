/**
 * Спецификация ID-less CourseBundle v4.
 *
 * @remarks
 * Покрывает структуру дерева, вычисление `ref`, отсутствие ID-полей,
 * `prerequisiteRefs`, санитизацию `criteria`, node-scoped экспорт,
 * валидацию контракта и round-trip `export → parse → import → export`.
 */

import { describe, expect, it } from 'vitest';

import type { CourseBundleV4 } from '../../../../entities/course/utils/course-bundle.types';
import { validateCourseBundleV4 } from '../../../../entities/course/utils/course-bundle.utils';
import {
  createDeterministicV4IdFactory,
  importCourseBundleV4,
} from '../../../../entities/course/utils/course-bundle-v4-import';
import type {
  ExportAncestors,
  ExtractedEntities,
  NormalizedEntity,
} from '../../core/export-context';
import type { ExportEntityKind } from '../../types';
import { parseCourseBundleRaw } from './json-serializers';
import { transformToV4 } from './coursebundle-v4';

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
  description: 'Описание курса',
  authorId: 'author-1',
  languagePair: { known: 'ru', learning: 'zh' },
  programIds: ['program-1'],
  published: true,
  order: 0,
});

const program = entity('program-1', 'program', {
  id: 'program-1',
  courseId: 'course-1',
  title: 'Программа',
  description: 'Описание программы',
  lessonIds: ['lesson-1', 'lesson-2'],
  prerequisiteProgramIds: ['program-2', 'program-9'],
  order: 0,
  published: true,
});

const program2 = entity('program-2', 'program', {
  id: 'program-2',
  courseId: 'course-1',
  title: 'Программа 2',
  description: '',
  lessonIds: [],
  order: 1,
});

const lesson1 = entity('lesson-1', 'lesson', {
  id: 'lesson-1',
  programId: 'program-1',
  title: 'Урок 1',
  description: 'Описание урока',
  scenarioIds: ['scenario-1'],
  prerequisiteLessonIds: ['lesson-2', 'lesson-9'],
  order: 0,
  published: true,
});

const lesson2 = entity('lesson-2', 'lesson', {
  id: 'lesson-2',
  programId: 'program-1',
  title: 'Урок 2',
  description: '',
  scenarioIds: [],
  prerequisiteLessonIds: [],
  order: 1,
});

const scenario1 = entity('scenario-1', 'scenario', {
  id: 'scenario-1',
  lessonId: 'lesson-1',
  title: 'Сценарий',
  description: 'Описание сценария',
  cardSource: { mode: 'fixed', cardIds: ['card-1', 'card-missing'] },
  order: 0,
  published: true,
});

const card1 = entity('card-1', 'card', {
  id: 'card-1',
  scenarioId: 'scenario-1',
  kind: 'select',
  title: 'Карточка',
  appearance: { theme: 'azure-blue', fontSize: 'md' },
  meta: {
    knownLanguage: 'ru',
    learningLanguage: 'zh',
    difficulty: 'beginner',
    pinyin: null,
    tones: null,
  },
  promptKnown: 'Вопрос',
  optionsLearning: ['Ответ'],
  correctIndex: 0,
  published: true,
  order: 0,
});

function fullEntities(): ExtractedEntities {
  return makeEntities({
    courses: [course],
    programs: [program, program2],
    lessons: [lesson1, lesson2],
    scenarios: [scenario1],
    cards: [card1],
  });
}

const ancestorCourse = entity('course-1', 'course', {
  id: 'course-1',
  title: 'Курс',
  description: 'Описание курса',
  languagePair: { known: 'ru', learning: 'zh' },
  programIds: ['program-1'],
  published: true,
});

const ancestorProgram = entity('program-1', 'program', {
  id: 'program-1',
  title: 'Программа',
  description: 'Описание программы',
  order: 0,
});

const ancestorLesson = entity('lesson-1', 'lesson', {
  id: 'lesson-1',
  title: 'Урок 1',
  description: 'Описание урока',
  order: 0,
});

const ancestorScenario = entity('scenario-1', 'scenario', {
  id: 'scenario-1',
  title: 'Сценарий',
  description: 'Описание сценария',
  cardSource: { mode: 'fixed', cardIds: ['card-1'] },
  order: 0,
});

function fullAncestors(): ExportAncestors {
  return {
    course: ancestorCourse,
    program: ancestorProgram,
    lesson: ancestorLesson,
    scenario: ancestorScenario,
  };
}

/** Рекурсивно собирает все ключи, матчащие `^id$|Id$`. */
function collectIdKeys(value: unknown, path = '', out: string[] = []): string[] {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectIdKeys(item, `${path}[${index}]`, out));
    return out;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const childPath = path ? `${path}.${key}` : key;
      if (/^id$|Id$/.test(key)) out.push(childPath);
      collectIdKeys(child, childPath, out);
    }
  }
  return out;
}

describe('transformToV4 — course root', () => {
  it('строит вложенное дерево и вычисляет ref из позиции', () => {
    const bundle = transformToV4(fullEntities(), {}, undefined, 'course', 'course-1');

    expect(bundle.formatVersion).toBe(4);
    expect(bundle.scope.kind).toBe('course');
    expect(bundle.scope.ref).toBe('c0');
    expect(bundle.scope.path).toEqual([{ kind: 'course', ref: 'c0', title: 'Курс' }]);
    expect(bundle.scope.ancestors).toEqual([]);
    expect(bundle.root).toEqual({ kind: 'course', ref: 'c0', title: 'Курс' });
    expect(bundle.sourceAuthor).toEqual({ login: 'author-1' });

    expect(bundle.course.ref).toBe('c0');
    expect(bundle.course.languagePair).toEqual({ known: 'ru', learning: 'zh' });
    expect(bundle.course.programs.map((item) => item.ref)).toEqual(['p0', 'p1']);
    expect(bundle.course.programs[0].lessons.map((item) => item.ref)).toEqual(['p0/l0', 'p0/l1']);
    expect(bundle.course.programs[0].lessons[0].scenarios[0].ref).toBe('p0/l0/s0');
    expect(bundle.course.programs[0].lessons[0].scenarios[0].cards[0].ref).toBe('p0/l0/s0/c0');
    expect(bundle.stats).toEqual({ programs: 2, lessons: 2, scenarios: 1, cards: 1 });
  });

  it('пишет реальную языковую пару курса без дефолтов', () => {
    const pairs = [
      { known: 'ru', learning: 'cpp' },
      { known: 'ru', learning: 'perl' },
      { known: 'ru', learning: 'zh' },
    ];

    for (const pair of pairs) {
      const courseWithPair = entity('course-1', 'course', {
        ...course.data,
        languagePair: pair,
      });

      const bundle = transformToV4(
        makeEntities({ courses: [courseWithPair] }),
        {},
        undefined,
        'course',
        'course-1',
      );

      expect(bundle.course.languagePair).toEqual(pair);
    }
  });

  it('падает с понятной ошибкой, если пара курса не задана', () => {
    const courseWithoutPair = entity('course-1', 'course', {
      id: 'course-1',
      title: 'Курс',
      description: '',
      programIds: [],
      published: true,
    });

    expect(() =>
      transformToV4(
        makeEntities({ courses: [courseWithoutPair] }),
        {},
        undefined,
        'course',
        'course-1',
      ),
    ).toThrow(/языковую пару курса/);
  });

  it('падает, если пара курса частичная или языки совпадают', () => {
    const partial = entity('course-1', 'course', {
      ...course.data,
      languagePair: { known: 'ru' },
    });
    const same = entity('course-1', 'course', {
      ...course.data,
      languagePair: { known: 'ru', learning: 'ru' },
    });

    for (const invalid of [partial, same]) {
      expect(() =>
        transformToV4(makeEntities({ courses: [invalid] }), {}, undefined, 'course', 'course-1'),
      ).toThrow(/языковую пару курса/);
    }
  });

  it('не содержит ни одного ID-подобного ключа', () => {
    const bundle = transformToV4(fullEntities(), {}, undefined, 'course', 'course-1');
    expect(collectIdKeys(bundle)).toEqual([]);
  });

  it('переводит prerequisites в ref, внешние — в externalReferences', () => {
    const bundle = transformToV4(fullEntities(), {}, undefined, 'course', 'course-1');

    expect(bundle.course.programs[0].prerequisiteRefs).toEqual(['p1']);
    expect(bundle.course.programs[0].lessons[0].prerequisiteRefs).toEqual(['p0/l1']);

    expect(bundle.externalReferences).toEqual(
      expect.arrayContaining([
        {
          kind: 'program',
          title: 'program-9',
          relation: 'prerequisiteProgram',
          fromRef: 'p0',
        },
        {
          kind: 'lesson',
          title: 'lesson-9',
          relation: 'prerequisiteLesson',
          fromRef: 'p0/l0',
        },
        {
          kind: 'card',
          title: 'card-missing',
          relation: 'cardUsedByScenario',
          fromRef: 'p0/l0/s0',
        },
      ]),
    );
  });

  it('не пишет список карточек в fixed cardSource', () => {
    const bundle = transformToV4(fullEntities(), {}, undefined, 'course', 'course-1');
    const scenario = bundle.course.programs[0].lessons[0].scenarios[0];

    expect(scenario.cardSource).toEqual({ mode: 'fixed' });
    expect(scenario.cards).toHaveLength(1);
  });
});

describe('transformToV4 — criteria', () => {
  it('санитизирует критерии и ставит resolvable: false', () => {
    const criteriaScenario = entity('scenario-c', 'scenario', {
      id: 'scenario-c',
      lessonId: 'lesson-1',
      title: 'Динамическая подборка',
      description: 'Сценарий по критериям',
      cardSource: {
        mode: 'criteria',
        criteria: {
          courseId: 'course-1',
          programId: 'program-1',
          lessonId: 'lesson-1',
          scenarioId: 'scenario-c',
          languagePairId: '1',
          scope: 'all',
          page: { offset: 0, limit: 10 },
          query: 'foo',
          tags: ['basics'],
        },
        limit: 20,
        sort: 'updatedAt',
        seed: 'seed-1',
      },
      published: true,
      order: 0,
    });

    const bundle = transformToV4(
      makeEntities({
        courses: [course],
        programs: [program],
        lessons: [lesson1],
        scenarios: [criteriaScenario],
        cards: [],
      }),
      {},
      undefined,
      'course',
      'course-1',
    );

    const scenario = bundle.course.programs[0].lessons[0].scenarios[0];
    expect(scenario.cards).toEqual([]);
    expect(scenario.cardSource).toEqual({
      mode: 'criteria',
      criteria: { query: 'foo', tags: ['basics'] },
      limit: 20,
      sort: 'updatedAt',
      seed: 'seed-1',
      resolvable: false,
    });
    expect(collectIdKeys(bundle)).toEqual([]);
  });
});

describe('transformToV4 — node-scoped lesson root', () => {
  it('усекает дерево и выносит внешние связи в externalReferences', () => {
    const bundle = transformToV4(
      makeEntities({
        courses: [course],
        programs: [program],
        lessons: [lesson1],
        scenarios: [scenario1],
        cards: [card1],
      }),
      fullAncestors(),
      { kind: 'lesson', id: 'lesson-1', title: 'Урок 1' },
      'lesson',
      'lesson-1',
    );

    expect(bundle.scope.kind).toBe('lesson');
    expect(bundle.scope.ref).toBe('p0/l0');
    expect(bundle.scope.path.map((entry) => entry.ref)).toEqual(['c0', 'p0', 'p0/l0']);
    expect(bundle.scope.ancestors.map((entry) => entry.ref)).toEqual(['c0', 'p0']);
    expect(bundle.root).toEqual({ kind: 'lesson', ref: 'p0/l0', title: 'Урок 1' });

    expect(bundle.course.programs).toHaveLength(1);
    expect(bundle.course.programs[0].lessons).toHaveLength(1);
    expect(bundle.course.programs[0].lessons[0].scenarios[0].ref).toBe('p0/l0/s0');

    expect(bundle.externalReferences).toEqual(
      expect.arrayContaining([
        {
          kind: 'program',
          title: 'program-2',
          relation: 'prerequisiteProgram',
          fromRef: 'p0',
        },
        {
          kind: 'lesson',
          title: 'lesson-2',
          relation: 'prerequisiteLesson',
          fromRef: 'p0/l0',
        },
      ]),
    );
  });
});

describe('validateCourseBundleV4', () => {
  function validBundle(): CourseBundleV4 {
    return transformToV4(fullEntities(), {}, undefined, 'course', 'course-1');
  }

  it('принимает корректный v4-пакет', () => {
    const result = validateCourseBundleV4(validBundle());
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('отклоняет пакет без языковой пары курса', () => {
    const bundle = validBundle() as unknown as { course: Record<string, unknown> };
    delete bundle.course['languagePair'];

    const result = validateCourseBundleV4(bundle as unknown as CourseBundleV4);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.startsWith('V4_LANGUAGE_PAIR_REQUIRED'))).toBe(true);
  });

  it('отклоняет пару с совпадающими языками', () => {
    const bundle = validBundle();
    bundle.course.languagePair = { known: 'ru', learning: 'ru' };

    const result = validateCourseBundleV4(bundle);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.startsWith('V4_LANGUAGE_PAIR_INVALID'))).toBe(true);
  });

  it('отклоняет ID-поля на любой глубине', () => {
    const bundle = validBundle() as unknown as {
      course: Record<string, unknown> & { programs: Record<string, unknown>[] };
    };
    bundle.course['id'] = 'course-1';
    bundle.course.programs[0]['courseId'] = 'course-1';

    const result = validateCourseBundleV4(bundle as unknown as CourseBundleV4);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.startsWith('V4_ID_FIELD: course.id'))).toBe(true);
    expect(
      result.errors.some((error) => error.startsWith('V4_ID_FIELD: course.programs[0].courseId')),
    ).toBe(true);
  });

  it('отклоняет dangling prerequisite ref', () => {
    const bundle = validBundle();
    bundle.course.programs[0].prerequisiteRefs = ['p99'];

    const result = validateCourseBundleV4(bundle);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.startsWith('V4_DANGLING_REF'))).toBe(true);
  });

  it('отклоняет duplicate ref', () => {
    const bundle = validBundle();
    bundle.course.programs[1].ref = 'p0';

    const result = validateCourseBundleV4(bundle);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.startsWith('V4_DUPLICATE_REF'))).toBe(true);
  });

  it('отклоняет criteria с resolvable: true', () => {
    const bundle = validBundle();
    const scenario = bundle.course.programs[0].lessons[0].scenarios[0];
    scenario.cardSource = {
      mode: 'criteria',
      criteria: {},
      resolvable: true,
    } as unknown as typeof scenario.cardSource;

    const result = validateCourseBundleV4(bundle);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.startsWith('V4_INVALID_CRITERIA'))).toBe(true);
  });
});

// ──────────────────────────────────────────────
// Round-trip: export v4 → parse → import → export v4
// ──────────────────────────────────────────────

/** Фикстура без внешних ссылок для чистого round-trip. */
function roundTripEntities(): ExtractedEntities {
  const rtProgram = entity('program-1', 'program', {
    id: 'program-1',
    courseId: 'course-1',
    title: 'Программа',
    description: 'Описание программы',
    lessonIds: ['lesson-1', 'lesson-2'],
    prerequisiteProgramIds: [],
    order: 0,
    published: true,
  });
  const rtLesson1 = entity('lesson-1', 'lesson', {
    id: 'lesson-1',
    programId: 'program-1',
    title: 'Урок 1',
    description: 'Описание урока',
    scenarioIds: ['scenario-1'],
    prerequisiteLessonIds: ['lesson-2'],
    order: 0,
    published: true,
  });
  const rtLesson2 = entity('lesson-2', 'lesson', {
    id: 'lesson-2',
    programId: 'program-1',
    title: 'Урок 2',
    description: '',
    scenarioIds: [],
    prerequisiteLessonIds: [],
    order: 1,
  });
  const rtScenario = entity('scenario-1', 'scenario', {
    id: 'scenario-1',
    lessonId: 'lesson-1',
    title: 'Сценарий',
    description: 'Описание сценария',
    cardSource: { mode: 'fixed', cardIds: ['card-1'] },
    order: 0,
    published: true,
  });

  return makeEntities({
    courses: [course],
    programs: [rtProgram],
    lessons: [rtLesson1, rtLesson2],
    scenarios: [rtScenario],
    cards: [card1],
  });
}

/** Удаляет нестабильные timestamp-ы для сравнения. */
function normalizeForCompare(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeForCompare(item));
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'exportedAt' || key === 'createdAt' || key === 'updatedAt') continue;
      result[key] = normalizeForCompare(child);
    }
    return result;
  }
  return value;
}

describe('authoring idea round-trip', () => {
  it('exports and imports authoringIdea/ideaUpdatedAt for lesson, scenario and card', () => {
    const ideaUpdatedAt = '2026-04-01T00:00:00.000Z';
    const entities = makeEntities({
      courses: [course],
      programs: [program],
      lessons: [
        entity('lesson-1', 'lesson', {
          ...lesson1.data,
          authoringIdea: '# Lesson idea',
          ideaUpdatedAt,
        }),
      ],
      scenarios: [
        entity('scenario-1', 'scenario', {
          ...scenario1.data,
          authoringIdea: '# Scenario idea',
          ideaUpdatedAt,
        }),
      ],
      cards: [
        entity('card-1', 'card', {
          ...card1.data,
          authoringIdea: '# Card idea',
          ideaUpdatedAt,
        }),
      ],
    });

    const bundle = transformToV4(entities, {}, undefined, 'course', 'course-1');
    const lessonNode = bundle.course.programs[0].lessons[0];
    const scenarioNode = lessonNode.scenarios[0];
    const cardNode = scenarioNode.cards[0];

    expect(lessonNode.authoringIdea).toBe('# Lesson idea');
    expect(lessonNode.ideaUpdatedAt).toBe(ideaUpdatedAt);
    expect(scenarioNode.authoringIdea).toBe('# Scenario idea');
    expect(scenarioNode.ideaUpdatedAt).toBe(ideaUpdatedAt);
    expect(cardNode.authoringIdea).toBe('# Card idea');
    expect(cardNode.ideaUpdatedAt).toBe(ideaUpdatedAt);

    const imported = importCourseBundleV4(bundle);

    expect(imported.lessons[0].authoringIdea).toBe('# Lesson idea');
    expect(imported.lessons[0].ideaUpdatedAt).toBe(ideaUpdatedAt);
    expect(imported.scenarios[0].authoringIdea).toBe('# Scenario idea');
    expect(imported.scenarios[0].ideaUpdatedAt).toBe(ideaUpdatedAt);
    expect(imported.cards[0].authoringIdea).toBe('# Card idea');
    expect(imported.cards[0].ideaUpdatedAt).toBe(ideaUpdatedAt);
  });

  it('exports and imports course.authoring', () => {
    const ideaUpdatedAt = '2026-04-01T00:00:00.000Z';
    const entities = makeEntities({
      courses: [
        entity('course-1', 'course', {
          ...course.data,
          authoring: {
            idea: '# Course idea',
            status: 'planned',
            ideaUpdatedAt,
          },
        }),
      ],
      programs: [program],
      lessons: [lesson1],
      scenarios: [scenario1],
      cards: [card1],
    });

    const bundle = transformToV4(entities, {}, undefined, 'course', 'course-1');
    expect(bundle.course.authoring?.idea).toBe('# Course idea');

    const imported = importCourseBundleV4(bundle);
    expect(imported.courses[0].authoring?.idea).toBe('# Course idea');
    expect(imported.courses[0].authoring?.ideaUpdatedAt).toBe(ideaUpdatedAt);
  });
});

describe('deterministic v4 IDs', () => {
  it('uses course slug as course ID and <slug>-<ref> for nested nodes', () => {
    const bundle = transformToV4(fullEntities(), {}, undefined, 'course', 'course-1');
    const factory = createDeterministicV4IdFactory(bundle);

    expect(factory({ kind: 'course', ref: 'c0' })).toBe('course-zh-a1');
    expect(factory({ kind: 'program', ref: 'p0' })).toBe('course-zh-a1-p0');
    expect(factory({ kind: 'lesson', ref: 'p0/l0' })).toBe('course-zh-a1-p0-l0');
    expect(factory({ kind: 'scenario', ref: 'p0/l0/s0' })).toBe('course-zh-a1-p0-l0-s0');
    expect(factory({ kind: 'card', ref: 'p0/l0/s0/c0' })).toBe('course-zh-a1-p0-l0-s0-c0');
  });

  it('is stable across repeated imports', () => {
    const bundle = transformToV4(fullEntities(), {}, undefined, 'course', 'course-1');
    const first = importCourseBundleV4(bundle, {
      generateId: createDeterministicV4IdFactory(bundle),
    });
    const second = importCourseBundleV4(bundle, {
      generateId: createDeterministicV4IdFactory(bundle),
    });

    expect(first.courses[0]?.id).toBe('course-zh-a1');
    expect(first.programs[0]?.id).toBe('course-zh-a1-p0');
    expect(first.lessons[0]?.id).toBe('course-zh-a1-p0-l0');
    expect(first.scenarios[0]?.id).toBe('course-zh-a1-p0-l0-s0');
    expect(first.cards[0]?.id).toBe('course-zh-a1-p0-l0-s0-c0');
    expect(first.cards.map((card) => card.id)).toEqual(second.cards.map((card) => card.id));
  });
});

describe('round-trip v4', () => {
  it('export v4 → parse → in-app import → export v4', () => {
    const exported = transformToV4(roundTripEntities(), {}, undefined, 'course', 'course-1');

    const parsed = parseCourseBundleRaw(JSON.stringify(exported));
    expect(parsed?.formatVersion).toBe(4);

    const imported = importCourseBundleV4(parsed as CourseBundleV4);
    expect(imported.courses).toHaveLength(1);
    expect(imported.programs).toHaveLength(1);
    expect(imported.lessons).toHaveLength(2);
    expect(imported.scenarios).toHaveLength(1);
    expect(imported.cards).toHaveLength(1);

    const reExported = transformToV4(
      makeEntities({
        courses: imported.courses.map((item) =>
          entity(item.id, 'course', item as unknown as Record<string, unknown>),
        ),
        programs: imported.programs.map((item) =>
          entity(item.id, 'program', item as unknown as Record<string, unknown>),
        ),
        lessons: imported.lessons.map((item) =>
          entity(item.id, 'lesson', item as unknown as Record<string, unknown>),
        ),
        scenarios: imported.scenarios.map((item) =>
          entity(item.id, 'scenario', item as unknown as Record<string, unknown>),
        ),
        cards: imported.cards.map((item) =>
          entity(item.id, 'card', item as unknown as Record<string, unknown>),
        ),
      }),
      {},
      undefined,
      'course',
      imported.courses[0].id,
    );

    expect(normalizeForCompare(reExported)).toEqual(normalizeForCompare(exported));
  });
});
