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
});
