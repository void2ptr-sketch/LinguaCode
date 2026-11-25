import { describe, expect, it } from 'vitest';

import type {
  CardNodeV4,
  CourseBundleV4,
  CourseNodeV4,
  LessonNodeV4,
  ProgramNodeV4,
  ScenarioNodeV4,
} from '../../../../entities/course/utils/course-bundle.types';
import { buildContentImportRequest } from './content-import-adapter';

const COURSE_REF = 'c0';
const PROGRAM_REF = 'p0';
const LESSON_REF = 'p0/l0';
const SCENARIO_REF = 'p0/l0/s0';
const CARD_REF = 'p0/l0/s0/c0';

function makeCard(overrides: Partial<CardNodeV4> = {}): CardNodeV4 {
  return {
    ref: CARD_REF,
    slug: 'card-1',
    kind: 'select',
    title: 'Card 1',
    appearance: { theme: 'azure-blue', fontSize: 'md' },
    meta: { pinyin: null, tones: null },
    promptKnown: 'Prompt',
    optionsLearning: ['A', 'B'],
    correctIndex: 0,
    ...overrides,
  };
}

function makeScenario(overrides: Partial<ScenarioNodeV4> = {}): ScenarioNodeV4 {
  return {
    ref: SCENARIO_REF,
    title: 'Scenario 1',
    description: 'Scenario description',
    published: true,
    cardSource: { mode: 'fixed' },
    cards: [makeCard()],
    ...overrides,
  };
}

function makeLesson(overrides: Partial<LessonNodeV4> = {}): LessonNodeV4 {
  return {
    ref: LESSON_REF,
    title: 'Lesson 1',
    description: 'Lesson description',
    published: true,
    scenarios: [makeScenario()],
    ...overrides,
  };
}

function makeProgram(overrides: Partial<ProgramNodeV4> = {}): ProgramNodeV4 {
  return {
    ref: PROGRAM_REF,
    title: 'Program 1',
    description: 'Program description',
    published: true,
    lessons: [makeLesson()],
    ...overrides,
  };
}

function makeCourse(overrides: Partial<CourseNodeV4> = {}): CourseNodeV4 {
  return {
    ref: COURSE_REF,
    slug: 'course-1',
    title: 'Course 1',
    description: 'Course description',
    languagePair: { known: 'ru', learning: 'en' },
    published: true,
    programs: [makeProgram()],
    ...overrides,
  };
}

function makeBundle(
  rootKind: CourseBundleV4['root']['kind'],
  rootRef: string,
  overrides: Partial<CourseBundleV4> = {},
): CourseBundleV4 {
  return {
    formatVersion: 4,
    exportedAt: '2026-11-21T00:00:00.000Z',
    sourceAuthor: { login: 'author-1' },
    scope: {
      kind: rootKind,
      ref: rootRef,
      title: 'Root',
      path: [{ kind: 'course', ref: COURSE_REF, title: 'Course 1' }],
      ancestors: [],
    },
    root: { kind: rootKind, ref: rootRef, title: 'Root' },
    course: makeCourse(),
    ...overrides,
  };
}

describe('buildContentImportRequest', () => {
  it('builds a course-root request without target and mode', () => {
    const bundle = makeBundle('course', COURSE_REF);
    const result = buildContentImportRequest(bundle, { dryRun: true, languagePairId: 7 });

    expect(result.mode).toBe('create-new-course');
    expect(result.target).toBeUndefined();
    expect(result.request).toMatchObject({
      formatVersion: 4,
      dryRun: true,
      root: { type: 'COURSE', key: COURSE_REF },
      author: { login: 'author-1' },
    });
    expect(result.request.courses).toHaveLength(1);
    expect(result.request.courses?.[0].languagePairId).toBe(7);
    // Коды пары передаются рядом с ID: бэкенд сверяет их и сообщает о расхождении.
    expect(result.request.courses?.[0].languagePair).toEqual({ known: 'ru', learning: 'en' });
    expect(result.request.programs?.[0].parentKey).toBe(COURSE_REF);
    expect(result.request.lessons?.[0].parentKey).toBe(PROGRAM_REF);
    expect(result.request.scenarios?.[0].parentKey).toBe(LESSON_REF);
    expect(result.request.cards?.[0].parentKey).toBe(SCENARIO_REF);
  });

  it('attaches a program root to the target course and drops ancestors', () => {
    const bundle = makeBundle('program', PROGRAM_REF);
    const result = buildContentImportRequest(bundle, {
      target: { kind: 'program', courseId: '10' },
    });

    expect(result.mode).toBe('attach');
    expect(result.target).toEqual({ kind: 'program', courseId: '10' });
    expect(result.request.mode).toBe('attach');
    expect(result.request.target).toEqual({ type: 'COURSE', id: 10 });
    expect(result.request.courses).toEqual([]);
    expect(result.request.programs).toHaveLength(1);
    expect(result.request.programs?.[0].parentKey).toBeUndefined();
    expect(result.request.lessons).toHaveLength(1);
    expect(result.request.lessons?.[0].parentKey).toBe(PROGRAM_REF);
  });

  it('attaches a lesson root to the target program', () => {
    const bundle = makeBundle('lesson', LESSON_REF);
    const result = buildContentImportRequest(bundle, {
      target: { kind: 'lesson', courseId: '10', programId: '20' },
    });

    expect(result.request.target).toEqual({ type: 'PROGRAM', id: 20 });
    expect(result.request.programs).toEqual([]);
    expect(result.request.lessons).toHaveLength(1);
    expect(result.request.lessons?.[0].parentKey).toBeUndefined();
    expect(result.request.scenarios?.[0].parentKey).toBe(LESSON_REF);
  });

  it('attaches a scenario root to the target lesson', () => {
    const bundle = makeBundle('scenario', SCENARIO_REF);
    const result = buildContentImportRequest(bundle, {
      target: { kind: 'scenario', courseId: '10', programId: '20', lessonId: '30' },
    });

    expect(result.request.target).toEqual({ type: 'LESSON', id: 30 });
    expect(result.request.lessons).toEqual([]);
    expect(result.request.scenarios).toHaveLength(1);
    expect(result.request.scenarios?.[0].parentKey).toBeUndefined();
    expect(result.request.cards?.[0].parentKey).toBe(SCENARIO_REF);
  });

  it('attaches a card root to the parent scenario (CARD is not a target)', () => {
    const bundle = makeBundle('card', CARD_REF);
    const result = buildContentImportRequest(bundle, {
      target: {
        kind: 'card',
        courseId: '10',
        programId: '20',
        lessonId: '30',
        scenarioId: '40',
      },
    });

    expect(result.request.target).toEqual({ type: 'SCENARIO', id: 40 });
    expect(result.request.cards).toHaveLength(1);
    expect(result.request.cards?.[0].parentKey).toBeUndefined();
    expect(result.request.cards?.[0].scenarioKey).toBeUndefined();
    expect(result.request.scenarios).toEqual([]);
  });

  it('moves kind-specific card fields and meta into dataJson', () => {
    const bundle = makeBundle('card', CARD_REF);
    const result = buildContentImportRequest(bundle);
    const card = result.request.cards?.[0];

    expect(card?.kind).toBe('select');
    expect(card?.tags).toEqual([]);
    expect(card?.dataJson).toMatchObject({
      promptKnown: 'Prompt',
      optionsLearning: ['A', 'B'],
      correctIndex: 0,
      meta: { pinyin: null, tones: null },
    });
    expect(card?.dataJson).not.toHaveProperty('ref');
    expect(card?.dataJson).not.toHaveProperty('slug');
  });

  it('applies criteriaPolicy fixed when a criteria scenario contains cards', () => {
    const criteriaScenario = makeScenario({
      cardSource: { mode: 'criteria', criteria: { query: 'x' }, resolvable: false },
    });
    const bundle = makeBundle('scenario', SCENARIO_REF, {
      course: makeCourse({
        programs: [
          makeProgram({
            lessons: [makeLesson({ scenarios: [criteriaScenario] })],
          }),
        ],
      }),
    });

    const result = buildContentImportRequest(bundle);

    expect(result.request.criteriaPolicy).toBe('fixed');
    expect(result.request.scenarios?.[0].cardKeys).toEqual([CARD_REF]);
    expect(result.warnings.map((warning) => warning.code)).toContain('CRITERIA_POLICY_APPLIED');
  });

  it('skips a detached card root and exposes it as detachedCards', () => {
    const detachedCard = makeCard({ ref: `${SCENARIO_REF}/d0` });
    const bundle = makeBundle('card', detachedCard.ref!, {
      root: { kind: 'card', ref: detachedCard.ref!, title: 'Card 1', detached: true },
      detachedCards: [detachedCard],
    });

    const result = buildContentImportRequest(bundle);

    expect(result.request.root.detached).toBe(true);
    expect(result.request.cards).toEqual([]);
    expect(result.request.detachedCards).toHaveLength(1);
    expect(result.warnings.map((warning) => warning.code)).toContain('DETACHED_ROOT');
  });

  it('computes refs from positions when explicit refs are absent', () => {
    const card = makeCard({ ref: undefined });
    const scenario = makeScenario({ ref: undefined, cards: [card] });
    const lesson = makeLesson({ ref: undefined, scenarios: [scenario] });
    const program = makeProgram({ ref: undefined, lessons: [lesson] });
    const course = makeCourse({ ref: undefined, programs: [program] });
    const bundle: CourseBundleV4 = {
      formatVersion: 4,
      exportedAt: '2026-11-21T00:00:00.000Z',
      scope: {
        kind: 'course',
        ref: 'c0',
        title: 'Course 1',
        path: [{ kind: 'course', ref: 'c0', title: 'Course 1' }],
        ancestors: [],
      },
      root: { kind: 'course', ref: 'c0', title: 'Course 1' },
      course,
    };

    const result = buildContentImportRequest(bundle);

    expect(result.request.root.key).toBe('c0');
    expect(result.request.programs?.[0].key).toBe('p0');
    expect(result.request.lessons?.[0].key).toBe('p0/l0');
    expect(result.request.scenarios?.[0].key).toBe('p0/l0/s0');
    expect(result.request.cards?.[0].key).toBe('p0/l0/s0/c0');
  });

  it('maps stage A lossless fields to the import DTO', () => {
    const createdAt = '2026-01-01T00:00:00.000Z';
    const ideaUpdatedAt = '2026-01-02T00:00:00.000Z';
    const bundle = makeBundle('course', COURSE_REF, {
      sourceAuthor: undefined,
      course: makeCourse({
        author: { login: 'alice' },
        requiredTier: 'STARTER',
        visibility: 'PRIVATE',
        createdAt,
        authoringIdea: '# Course idea',
        ideaUpdatedAt,
        practiceSettings: { mode: 'open' },
        order: 2,
        programs: [
          makeProgram({
            slug: 'program-slug',
            visibility: 'UNLISTED',
            createdAt,
            order: 1,
            authoringIdea: '# Program idea',
            lessons: [
              makeLesson({
                slug: 'lesson-slug',
                visibility: 'PRIVATE',
                createdAt,
                order: 2,
                authoringIdea: '# Lesson idea',
                scenarios: [
                  makeScenario({
                    slug: 'scenario-slug',
                    visibility: 'PUBLIC',
                    createdAt,
                    order: 3,
                    authoringIdea: '# Scenario idea',
                    cards: [
                      makeCard({
                        visibility: 'PUBLIC',
                        createdAt,
                        order: 4,
                        authoringIdea: '# Card idea',
                        ideaUpdatedAt,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    });

    const result = buildContentImportRequest(bundle);
    const course = result.request.courses?.[0];
    const program = result.request.programs?.[0];
    const lesson = result.request.lessons?.[0];
    const scenario = result.request.scenarios?.[0];
    const card = result.request.cards?.[0];

    expect(result.request.author).toEqual({ login: 'alice' });
    expect(course).toMatchObject({
      slug: 'course-1',
      order: 2,
      requiredTier: 'STARTER',
      visibility: 'PRIVATE',
      createdAt,
      authoringIdea: '# Course idea',
      ideaUpdatedAt,
      practiceSettings: '{"mode":"open"}',
    });
    expect(program).toMatchObject({
      slug: 'program-slug',
      order: 1,
      visibility: 'UNLISTED',
      createdAt,
      authoringIdea: '# Program idea',
    });
    expect(lesson).toMatchObject({
      slug: 'lesson-slug',
      order: 2,
      visibility: 'PRIVATE',
      createdAt,
      authoringIdea: '# Lesson idea',
    });
    expect(scenario).toMatchObject({
      slug: 'scenario-slug',
      order: 3,
      visibility: 'PUBLIC',
      createdAt,
      authoringIdea: '# Scenario idea',
    });
    expect(card).toMatchObject({
      visibility: 'PUBLIC',
      createdAt,
      authoringIdea: '# Card idea',
      ideaUpdatedAt,
    });
    // Authoring-поля теперь top-level, а не дублируются в dataJson.
    expect(card?.dataJson).not.toHaveProperty('authoringIdea');
    expect(card?.dataJson).not.toHaveProperty('ideaUpdatedAt');
    expect(card?.dataJson).not.toHaveProperty('visibility');
  });

  it('does not force published and falls back to course.author.login', () => {
    const bundle = makeBundle('course', COURSE_REF, {
      sourceAuthor: undefined,
      course: makeCourse({
        author: { login: 'bob' },
        published: false,
        programs: [
          makeProgram({
            published: false,
            lessons: [
              makeLesson({ published: false, scenarios: [makeScenario({ published: false })] }),
            ],
          }),
        ],
      }),
    });

    const result = buildContentImportRequest(bundle);

    expect(result.request.author).toEqual({ login: 'bob' });
    expect(result.request.courses?.[0].published).toBe(false);
    expect(result.request.programs?.[0].published).toBe(false);
    expect(result.request.lessons?.[0].published).toBe(false);
    expect(result.request.scenarios?.[0].published).toBe(false);
  });

  it('warns when prerequisiteRefs are dropped by backend import', () => {
    const bundle = makeBundle('course', COURSE_REF, {
      course: makeCourse({
        programs: [
          makeProgram({
            prerequisiteRefs: ['p9'],
            lessons: [makeLesson({ prerequisiteRefs: ['p0/l9'] })],
          }),
        ],
      }),
    });

    const result = buildContentImportRequest(bundle);

    expect(result.warnings.map((warning) => warning.code)).toContain('PREREQUISITE_REFS_DROPPED');
  });

  it('keeps meta catalog-only and sends difficulty/tags/published top-level', () => {
    const card = makeCard({
      difficulty: 'BEGINNER' as CardNodeV4['difficulty'],
      tags: ['basics'],
      published: true,
      requiredTier: 'FREE',
      meta: {
        knownLanguage: 'ru',
        learningLanguage: 'en',
        difficulty: 'BEGINNER',
        tags: ['basics'],
        published: true,
        requiredTier: 'FREE',
        pinyin: null,
        tones: null,
      } as unknown as CardNodeV4['meta'],
    });
    const bundle = makeBundle('card', CARD_REF, {
      course: makeCourse({
        programs: [
          makeProgram({ lessons: [makeLesson({ scenarios: [makeScenario({ cards: [card] })] })] }),
        ],
      }),
    });

    const result = buildContentImportRequest(bundle);
    const mapped = result.request.cards?.[0];

    expect(mapped?.kind).toBe('select');
    expect(mapped?.difficulty).toBe('beginner');
    expect(mapped?.tags).toEqual(['basics']);
    expect(mapped?.published).toBe(true);
    expect(mapped?.dataJson).toMatchObject({
      meta: {
        knownLanguage: 'ru',
        learningLanguage: 'en',
        pinyin: null,
        tones: null,
      },
    });
    const meta = (mapped?.dataJson as Record<string, unknown>)['meta'] as Record<string, unknown>;
    expect(meta).not.toHaveProperty('difficulty');
    expect(meta).not.toHaveProperty('tags');
    expect(meta).not.toHaveProperty('published');
    expect(meta).not.toHaveProperty('requiredTier');
  });

  it('does not leak raw content/dataJson/card_order into dataJson', () => {
    const card = makeCard({
      content: JSON.stringify({ promptKnown: 'raw' }),
      dataJson: { nested: true },
      card_order: 5,
    } as Partial<CardNodeV4>);
    const bundle = makeBundle('card', CARD_REF, {
      course: makeCourse({
        programs: [
          makeProgram({ lessons: [makeLesson({ scenarios: [makeScenario({ cards: [card] })] })] }),
        ],
      }),
    });

    const result = buildContentImportRequest(bundle);
    const dataJson = result.request.cards?.[0].dataJson as Record<string, unknown>;

    expect(dataJson).not.toHaveProperty('content');
    expect(dataJson).not.toHaveProperty('dataJson');
    expect(dataJson).not.toHaveProperty('card_order');
  });

  it('falls back to naturalKey when slug is absent', () => {
    const bundle = makeBundle('course', COURSE_REF, {
      course: makeCourse({
        slug: undefined,
        naturalKey: 'course-natural',
        programs: [
          makeProgram({
            slug: undefined,
            naturalKey: 'program-natural',
            lessons: [makeLesson({ slug: undefined, naturalKey: 'lesson-natural' })],
          }),
        ],
      }),
    });

    const result = buildContentImportRequest(bundle);

    expect(result.request.courses?.[0].slug).toBe('course-natural');
    expect(result.request.programs?.[0].slug).toBe('program-natural');
    expect(result.request.lessons?.[0].slug).toBe('lesson-natural');
  });
});
