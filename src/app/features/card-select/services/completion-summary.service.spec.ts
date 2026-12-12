import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../../../entities/card/model';
import type { CourseWithPrograms, Lesson } from '../../../entities/course/model';
import type { ProgramWithLessons } from '../../../entities/program/model';
import { LearningResultsStore } from '../../../entities/learning/model/learning-results.store';
import { ScenarioSearchService } from '../../../entities/scenario';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { CardSelectFlowService } from './card-select-flow.service';
import { CardSelectStore } from './card-select.store';
import { CompletionSummaryService } from './completion-summary.service';

const makeLesson = (id: string, order: number, scenarioIds: readonly string[]): Lesson =>
  ({
    id,
    programId: 'p1',
    title: `Lesson ${id}`,
    description: '',
    scenarioIds,
    prerequisiteLessonIds: [],
    order,
    updatedAt: '2026-01-01T00:00:00.000Z',
  }) as Lesson;

const makeProgram = (id: string, order: number, lessons: readonly Lesson[]): ProgramWithLessons =>
  ({
    id,
    courseId: 'course-1',
    title: `Program ${id}`,
    description: '',
    order,
    updatedAt: '2026-01-01T00:00:00.000Z',
    lessons,
  }) as ProgramWithLessons;

const makeCourse = (programs: readonly ProgramWithLessons[]): CourseWithPrograms =>
  ({
    id: 'course-1',
    title: 'Course',
    description: '',
    programIds: programs.map((program) => program.id),
    programs,
    languagePair: { known: 'ru', learning: 'en' },
    order: 0,
    updatedAt: '2026-01-01T00:00:00.000Z',
  }) as unknown as CourseWithPrograms;

const makeCard = (id: string, kind: Card['kind'], title = `Card ${id}`): Card =>
  ({
    id,
    kind,
    title,
    appearance: { theme: 'azure-blue', fontSize: 'md' },
  }) as unknown as Card;

const COURSE = makeCourse([
  makeProgram('p1', 1, [makeLesson('l1', 1, ['s1', 's2']), makeLesson('l2', 2, ['s3'])]),
  makeProgram('p2', 2, [makeLesson('l3', 1, ['s4'])]),
]);

type ResultsMap = Map<string, boolean[]>;

const makeResultsStore = (results: ResultsMap) => ({
  resultsForScenario: (scenarioId: string) =>
    (results.get(scenarioId) ?? []).map((correct, index) => ({
      id: `${scenarioId}-${index}`,
      userId: 'u1',
      cardId: `c-${scenarioId}-${index}`,
      scenarioId,
      correct,
      answeredAt: '2026-01-01T00:00:00.000Z',
    })),
  scenarioSetProgress: (scenarioIds: readonly string[]) => {
    const unique = [...new Set(scenarioIds)];
    const completed = unique.filter((id) => (results.get(id)?.length ?? 0) > 0).length;
    return {
      completed,
      total: unique.length,
      percent: unique.length > 0 ? Math.round((completed / unique.length) * 100) : 0,
    };
  },
  isLessonCompleted: (scenarioIds: readonly string[]) =>
    scenarioIds.length > 0 && scenarioIds.every((id) => (results.get(id)?.length ?? 0) > 0),
  isCourseCompleted: (lessons: readonly { scenarioIds: readonly string[] }[]) => {
    const ids = [...new Set(lessons.flatMap((lesson) => lesson.scenarioIds))];
    return ids.length > 0 && ids.every((id) => (results.get(id)?.length ?? 0) > 0);
  },
});

type SetupOptions = {
  completed?: boolean;
  scenarioId?: string;
  lessonId?: string;
  courseId?: string;
  lessonScenarioIds?: readonly string[];
  course?: CourseWithPrograms | null;
  answers?: ReadonlyMap<string, boolean>;
  cards?: readonly Card[];
  allCardIds?: readonly string[];
  titles?: { scenario?: string; lesson?: string; course?: string };
  results?: ResultsMap;
  scenarioTitles?: Record<string, string>;
};

function setup(options: SetupOptions = {}) {
  const answers = signal<ReadonlyMap<string, boolean>>(options.answers ?? new Map());
  const cards = signal<readonly Card[]>(options.cards ?? []);
  const completed = signal(options.completed ?? true);
  const lessonScenarioIds = signal<readonly string[]>(options.lessonScenarioIds ?? []);
  const courseLessons = signal(
    (options.course ?? COURSE).programs.flatMap((program) =>
      (program.lessons ?? []).map((lesson) => ({
        lessonId: lesson.id,
        scenarioIds: lesson.scenarioIds,
      })),
    ),
  );

  const store = {
    completed,
    scenarioId: signal(options.scenarioId ?? 's1'),
    allCardIds: signal(options.allCardIds ?? ['c1', 'c2']),
    cards,
    sessionAnswers: answers,
    sessionAnsweredCount: () => answers().size,
    sessionCorrectCount: () => [...answers().values()].filter(Boolean).length,
    sessionAccuracyPercent: () => {
      const total = answers().size;
      if (total === 0) return 0;
      return Math.round(([...answers().values()].filter(Boolean).length / total) * 100);
    },
  };

  const flow = {
    selectedLessonId: signal(options.lessonId ?? ''),
    selectedCourseId: signal(options.courseId ?? ''),
    currentCourse: signal(options.course === undefined ? COURSE : options.course),
    lessonScenarioIds,
    courseLessons,
    scenarioTitle: signal(options.titles?.scenario ?? 'Scenario'),
    lessonTitle: signal(options.titles?.lesson ?? 'Lesson'),
    courseTitle: signal(options.titles?.course ?? 'Course'),
  };

  const scenarioTitles = options.scenarioTitles ?? {};
  const scenarioSearch = {
    getById: vi.fn(async (scenarioId: string) => {
      const title = scenarioTitles[scenarioId];
      if (title === undefined) {
        throw new Error('not found');
      }
      return { id: scenarioId, title };
    }),
  };

  const resultsStore = makeResultsStore(options.results ?? new Map());

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      CompletionSummaryService,
      { provide: CardSelectStore, useValue: store },
      { provide: CardSelectFlowService, useValue: flow },
      { provide: LearningResultsStore, useValue: resultsStore },
      { provide: ScenarioSearchService, useValue: scenarioSearch },
      {
        provide: AppLoggerService,
        useValue: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
      },
    ],
  });

  const service = TestBed.inject(CompletionSummaryService);
  return { service, store, flow, scenarioSearch };
}

describe('CompletionSummaryService', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('returns null when the session is not completed', async () => {
    const { service } = setup({ completed: false });
    await expect(service.build()).resolves.toBeNull();
  });

  it('builds a scenario-only summary for free practice', async () => {
    const { service } = setup({
      scenarioId: 's1',
      answers: new Map([
        ['c1', true],
        ['c2', true],
      ]),
    });

    const summary = await service.build();

    expect(summary).not.toBeNull();
    expect(summary!.maxLevel).toBe('scenario');
    expect(summary!.levelBlocks).toHaveLength(1);
    expect(summary!.levelBlocks[0]).toMatchObject({
      level: 'scenario',
      answered: 2,
      total: 2,
      correct: 2,
      accuracyPercent: 100,
      progressPercent: 100,
    });
    expect(summary!.session).toEqual({ answered: 2, correct: 2, accuracyPercent: 100 });
    expect(summary!.motivation.headline).toBe('Сценарий завершён');
    expect(summary!.nextAction).toEqual({ kind: 'catalog', label: 'Выбрать другой курс' });
    expect(summary!.attention).toEqual([
      expect.objectContaining({ severity: 'info', title: 'Отличный результат' }),
    ]);
  });

  it('detects a completed lesson and suggests the next lesson', async () => {
    const { service } = setup({
      scenarioId: 's2',
      lessonId: 'l1',
      lessonScenarioIds: ['s1', 's2'],
      titles: { lesson: 'Lesson One' },
      results: new Map([
        ['s1', [true]],
        ['s2', [true]],
      ]),
      answers: new Map([['c1', true]]),
    });

    const summary = await service.build();

    expect(summary!.maxLevel).toBe('lesson');
    expect(summary!.levelBlocks.map((block) => block.level)).toEqual(['scenario', 'lesson']);
    expect(summary!.levelBlocks[1]).toMatchObject({
      level: 'lesson',
      title: 'Lesson One',
      answered: 2,
      total: 2,
      progressPercent: 100,
    });
    expect(summary!.motivation.headline).toBe('Урок завершён');
    expect(summary!.nextAction).toEqual({
      kind: 'next-lesson',
      lessonId: 'l2',
      label: 'Следующий урок: Lesson l2',
    });
  });

  it('detects a completed program and suggests the next program', async () => {
    const { service } = setup({
      scenarioId: 's3',
      lessonId: 'l2',
      lessonScenarioIds: ['s3'],
      results: new Map([
        ['s1', [true]],
        ['s2', [true]],
        ['s3', [true]],
      ]),
      answers: new Map([['c1', true]]),
    });

    const summary = await service.build();

    expect(summary!.maxLevel).toBe('program');
    expect(summary!.levelBlocks.map((block) => block.level)).toEqual([
      'scenario',
      'lesson',
      'program',
    ]);
    expect(summary!.motivation.headline).toBe('Программа пройдена');
    expect(summary!.nextAction).toEqual({
      kind: 'next-program',
      programId: 'p2',
      label: 'Следующая программа: Program p2',
    });
  });

  it('detects a completed course and suggests the journey', async () => {
    const { service } = setup({
      scenarioId: 's4',
      lessonId: 'l3',
      courseId: 'course-1',
      lessonScenarioIds: ['s4'],
      results: new Map([
        ['s1', [true]],
        ['s2', [true]],
        ['s3', [true]],
        ['s4', [true]],
      ]),
      answers: new Map([['c1', true]]),
    });

    const summary = await service.build();

    expect(summary!.maxLevel).toBe('course');
    expect(summary!.levelBlocks).toHaveLength(4);
    expect(summary!.motivation.headline).toBe('Курс завершён!');
    expect(summary!.nextAction).toEqual({
      kind: 'journey',
      courseId: 'course-1',
      label: 'Открыть путь обучения',
    });
  });

  it('prioritises the next scenario in the current lesson', async () => {
    const { service } = setup({
      scenarioId: 's1',
      lessonId: 'l1',
      lessonScenarioIds: ['s1', 's2'],
      answers: new Map([['c1', true]]),
    });

    const summary = await service.build();

    expect(summary!.nextAction).toEqual({
      kind: 'next-scenario',
      scenarioId: 's2',
      label: 'Следующий сценарий урока',
    });
  });

  it('adds attention items for low accuracy, dominant card kind and concrete cards', async () => {
    const { service } = setup({
      answers: new Map([
        ['c1', false],
        ['c2', false],
        ['c3', false],
        ['c4', true],
      ]),
      cards: [
        makeCard('c1', 'select', 'First'),
        makeCard('c2', 'select', 'Second'),
        makeCard('c3', 'keyboard', 'Third'),
        makeCard('c4', 'select', 'Fourth'),
      ],
    });

    const summary = await service.build();
    const titles = summary!.attention.map((item) => item.title);

    expect(titles).toContain('Повторите сценарий');
    expect(titles.some((title) => title.includes('выбор варианта'))).toBe(true);
    expect(titles).toContain('Разберите карточки');
    expect(summary!.attention.some((item) => item.severity === 'high')).toBe(true);
  });

  it('names a weak scenario inside the completed scope', async () => {
    const { service } = setup({
      scenarioId: 's2',
      lessonId: 'l1',
      lessonScenarioIds: ['s1', 's2'],
      answers: new Map([['c1', true]]),
      results: new Map([
        ['s1', [false, false]],
        ['s2', [true]],
      ]),
      scenarioTitles: { s1: 'Greetings' },
    });

    const summary = await service.build();
    const weak = summary!.attention.find((item) => item.title.startsWith('Слабый сценарий'));

    expect(weak).toBeDefined();
    expect(weak!.title).toBe('Слабый сценарий: «Greetings»');
    expect(weak!.targetScenarioId).toBe('s1');
  });
});
