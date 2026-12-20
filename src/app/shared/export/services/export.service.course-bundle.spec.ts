/**
 * Регрессия: course-root JSON v3 должен экспортировать полное поддерево,
 * даже если `GET /courses/:id/bundle` не связывает уроки со сценариями.
 *
 * @remarks
 * Реальный `CourseExportBundle` (OpenAPI) содержит:
 * - `LessonExport.scenarioIds` — может быть пустым (backend не проецирует связь);
 * - `ScenarioExport` — без `lessonId`, `cardSource` — JSON-строка;
 * - `CardExport` — с `scenarioId`.
 *
 * Поэтому bundle сам по себе не позволяет восстановить `lesson → scenario`.
 * Сервис обязан догрузить сценарии через `getByLessonId`/`getByIdBatch`,
 * а карточки — через `getByIds` (fixed/snapshot `cardIds`).
 */

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExportService, initExportRegistry } from './export.service';
import { ExportRegistry } from '../core/export-registry';
import { JsonFormatAdapter } from '../formats/json/json-adapter';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { CoursesApiService } from '../../../entities/course/api/courses-api.service';
import { ProgramsApiService } from '../../../entities/program/api/programs-api.service';
import { LessonsApiService } from '../../../entities/lesson/api/lessons-api.service';
import { ScenariosApiService } from '../../../entities/scenario/api/scenarios-api.service';
import { CardsApiService } from '../../../entities/card/api/cards-api.service';
import { CourseAdapter } from '../../../entities/course/export/export.adapter';
import { ProgramAdapter } from '../../../entities/program/export/export.adapter';
import { LessonAdapter } from '../../../entities/lesson/export/export.adapter';
import { ScenarioAdapter } from '../../../entities/scenario/export/export.adapter';
import { CardAdapter } from '../../../entities/card/export/export.adapter';
import type { ExportScope } from '../types';
import type { CourseBundleV3 } from '../../../entities/course/utils/course-bundle.types';

type JsonRecord = Record<string, unknown>;
type MockFn = ReturnType<typeof vi.fn>;

/** Регистрирует реальные адаптеры в глобальном registry (как app.config.ts). */
function registerRealAdapters(): void {
  const registry = new ExportRegistry();
  registry.registerEntity(CourseAdapter);
  registry.registerEntity(ProgramAdapter);
  registry.registerEntity(LessonAdapter);
  registry.registerEntity(ScenarioAdapter);
  registry.registerEntity(CardAdapter);
  registry.registerFormat(JsonFormatAdapter);
  initExportRegistry(registry);
}

type ServiceMocks = {
  bundle: JsonRecord;
  scenariosByLesson?: Record<string, JsonRecord[]>;
  scenariosById?: Record<string, JsonRecord>;
  cardsById?: Record<string, JsonRecord>;
  coursesApi?: Record<string, unknown>;
  programsApi?: Record<string, unknown>;
};

/** Собирает ExportService с моками API-сервисов. */
function makeService(options: ServiceMocks): {
  service: ExportService;
  scenariosApi: Record<string, MockFn>;
  cardsApi: Record<string, MockFn>;
} {
  const scenariosApi = {
    getById: vi.fn(async (id: string) => options.scenariosById?.[id]),
    getByIdBatch: vi.fn(async (ids: readonly string[]) =>
      ids.map((id) => options.scenariosById?.[id]).filter(Boolean),
    ),
    getByLessonId: vi.fn(async (lessonId: string) => options.scenariosByLesson?.[lessonId] ?? []),
  };

  const cardsApi = {
    getById: vi.fn(async (id: string) => options.cardsById?.[id]),
    getByIds: vi.fn(async (ids: readonly string[]) =>
      ids.map((id) => options.cardsById?.[id]).filter(Boolean),
    ),
  };

  const coursesApi = {
    getBundle: vi.fn(async () => options.bundle),
    getById: vi.fn(),
    ...options.coursesApi,
  };
  const programsApi = {
    getById: vi.fn(),
    getByCourse: vi.fn(async () => []),
    ...options.programsApi,
  };

  TestBed.configureTestingModule({
    providers: [
      ExportService,
      {
        provide: AppLoggerService,
        useValue: { info: vi.fn(), error: vi.fn(), debug: vi.fn(), warn: vi.fn() },
      },
      { provide: ErrorToastService, useValue: { show: vi.fn() } },
      { provide: CoursesApiService, useValue: coursesApi },
      { provide: ProgramsApiService, useValue: programsApi },
      {
        provide: LessonsApiService,
        useValue: { getById: vi.fn(), getByProgramId: vi.fn(async () => []) },
      },
      { provide: ScenariosApiService, useValue: scenariosApi },
      { provide: CardsApiService, useValue: cardsApi },
    ],
  });

  const service = TestBed.inject(ExportService);
  vi.spyOn(
    service as unknown as { downloadBlob: (blob: Blob, fileName: string) => void },
    'downloadBlob',
  ).mockImplementation(() => undefined);

  return {
    service,
    scenariosApi: scenariosApi as unknown as Record<string, MockFn>,
    cardsApi: cardsApi as unknown as Record<string, MockFn>,
  };
}

/** Извлекает JSON из Blob результата. */
async function readBundle(blob: Blob): Promise<CourseBundleV3> {
  return JSON.parse(await blob.text()) as CourseBundleV3;
}

/** Рекурсивно ищет ключи, матчащие `^id$|Id$` (контракт v4 их запрещает). */
function hasIdField(value: unknown): boolean {
  if (Array.isArray(value)) return value.some((item) => hasIdField(item));
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).some(
      ([key, child]) => /^id$|Id$/.test(key) || hasIdField(child),
    );
  }
  return false;
}

/** Минимальная карточка для v3 (kind в lowercase → frontend Card). */
function makeCard(id: string, scenarioId?: string, order = 0): JsonRecord {
  return {
    id,
    kind: 'flip',
    title: `Card ${id}`,
    scenarioId,
    order,
  };
}

/** Минимальный сценарий. */
function makeScenario(
  id: string,
  cardSource: JsonRecord,
  lessonId?: string,
  order = 0,
): JsonRecord {
  return {
    id,
    title: `Scenario ${id}`,
    description: '',
    authorId: 'system',
    published: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    cardSource,
    lessonId,
    order,
  };
}

/** Базовый bundle: course → program → lesson. */
function makeBundle(overrides: JsonRecord = {}): JsonRecord {
  return {
    courses: [
      {
        id: 'course-1',
        title: 'Курс',
        languagePair: { known: 'ru', learning: 'en' },
        programIds: ['program-1'],
      },
    ],
    programs: [
      {
        id: 'program-1',
        courseId: 'course-1',
        title: 'Программа',
        lessonIds: ['lesson-1'],
        order: 0,
      },
    ],
    lessons: [
      {
        id: 'lesson-1',
        programId: 'program-1',
        title: 'Урок',
        scenarioIds: [],
        prerequisiteLessonIds: [],
        order: 0,
      },
    ],
    scenarios: [],
    cards: [],
    cardIndexMeta: {},
    ...overrides,
  };
}

const scope: ExportScope = { kind: 'course', id: 'course-1', title: 'Курс' };

describe('ExportService — course bundle reconciliation', () => {
  beforeAll(() => {
    registerRealAdapters();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lesson.scenarioIds пуст, но scenario.lessonId задан — сценарий включается', async () => {
    const { service } = makeService({
      bundle: makeBundle({
        scenarios: [makeScenario('scenario-1', { mode: 'fixed', cardIds: [] }, 'lesson-1')],
      }),
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    expect(bundle.programs[0].lessons[0].lesson.scenarioIds).toEqual(['scenario-1']);
    expect(bundle.programs[0].lessons[0].scenarios).toHaveLength(1);
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 0 });
  });

  it('bundle не связывает scenario с lesson — сценарии догружаются через API', async () => {
    const scenario = makeScenario('scenario-1', { mode: 'fixed', cardIds: ['card-1'] }, 'lesson-1');
    const { service, scenariosApi } = makeService({
      bundle: makeBundle({
        // ScenarioExport: нет lessonId, cardSource — JSON-строка.
        scenarios: [{ id: 'scenario-1', title: 'S', cardSource: '{"mode":"fixed"}' }],
      }),
      scenariosByLesson: { 'lesson-1': [scenario] },
      scenariosById: { 'scenario-1': scenario },
      cardsById: { 'card-1': makeCard('card-1', 'scenario-1') },
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    expect(scenariosApi['getByLessonId']).toHaveBeenCalledWith('lesson-1');
    expect(bundle.programs[0].lessons[0].lesson.scenarioIds).toEqual(['scenario-1']);
    expect(bundle.programs[0].lessons[0].scenarios).toHaveLength(1);
    expect(bundle.programs[0].lessons[0].scenarios[0].scenario.cardSource).toEqual({
      mode: 'fixed',
      cardIds: ['card-1'],
    });
    expect(bundle.programs[0].lessons[0].scenarios[0].cards).toHaveLength(1);
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });

  it('bundle без scenarios/cards — сервис загружает их через API', async () => {
    const scenario = makeScenario('scenario-1', { mode: 'fixed', cardIds: ['card-1'] }, 'lesson-1');
    const { service, scenariosApi, cardsApi } = makeService({
      bundle: makeBundle(),
      scenariosByLesson: { 'lesson-1': [scenario] },
      scenariosById: { 'scenario-1': scenario },
      cardsById: { 'card-1': makeCard('card-1', 'scenario-1') },
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    expect(scenariosApi['getByLessonId']).toHaveBeenCalledWith('lesson-1');
    expect(cardsApi['getByIds']).toHaveBeenCalledWith(['card-1']);
    expect(bundle.programs[0].lessons[0].lesson.scenarioIds).toEqual(['scenario-1']);
    expect(bundle.programs[0].lessons[0].scenarios[0].cards[0].card.id).toBe('card-1');
    expect(bundle.cardIndexMeta['card-1']).toEqual({ pinyin: null, tones: null });
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });

  it('fixed без cardIds: карточки находятся по card.scenarioId', async () => {
    const { service } = makeService({
      bundle: makeBundle({
        lessons: [
          {
            id: 'lesson-1',
            programId: 'program-1',
            title: 'Урок',
            scenarioIds: ['scenario-1'],
            prerequisiteLessonIds: [],
            order: 0,
          },
        ],
        scenarios: [makeScenario('scenario-1', { mode: 'fixed' }, 'lesson-1')],
        cards: [makeCard('card-1', 'scenario-1', 0)],
      }),
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    const scenarioBundle = bundle.programs[0].lessons[0].scenarios[0];
    expect(scenarioBundle.scenario.cardSource).toEqual({ mode: 'fixed', cardIds: ['card-1'] });
    expect(scenarioBundle.cards.map((item) => item.card.id)).toEqual(['card-1']);
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });

  it('criteria-сценарий не получает статических карточек', async () => {
    const { service } = makeService({
      bundle: makeBundle({
        lessons: [
          {
            id: 'lesson-1',
            programId: 'program-1',
            title: 'Урок',
            scenarioIds: ['scenario-criteria'],
            prerequisiteLessonIds: [],
            order: 0,
          },
        ],
        scenarios: [
          makeScenario('scenario-criteria', { mode: 'criteria', criteria: {} }, 'lesson-1'),
        ],
        cards: [makeCard('card-1', 'scenario-criteria', 0)],
      }),
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    const scenarioBundle = bundle.programs[0].lessons[0].scenarios[0];
    expect(scenarioBundle.scenario.cardSource).toEqual({ mode: 'criteria', criteria: {} });
    expect(scenarioBundle.cards).toEqual([]);
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 0 });
  });

  it('cardSource-строка "criteria" остаётся criteria и не даёт карточек', async () => {
    const { service } = makeService({
      bundle: makeBundle({
        lessons: [
          {
            id: 'lesson-1',
            programId: 'program-1',
            title: 'Урок',
            scenarioIds: ['scenario-criteria'],
            prerequisiteLessonIds: [],
            order: 0,
          },
        ],
        scenarios: [
          {
            id: 'scenario-criteria',
            title: 'Criteria',
            description: '',
            cardSource: 'criteria',
          },
        ],
        cards: [makeCard('card-1', 'scenario-criteria', 0)],
      }),
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    const scenarioBundle = bundle.programs[0].lessons[0].scenarios[0];
    expect(scenarioBundle.scenario.cardSource).toEqual({ mode: 'criteria' });
    expect(scenarioBundle.cards).toEqual([]);
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 0 });
  });

  it('явные ID-массивы задают порядок, обратные ссылки дописываются без дублей', async () => {
    const { service } = makeService({
      bundle: makeBundle({
        lessons: [
          {
            id: 'lesson-1',
            programId: 'program-1',
            title: 'Урок',
            scenarioIds: ['scenario-b', 'scenario-a'],
            prerequisiteLessonIds: [],
            order: 0,
          },
        ],
        scenarios: [
          makeScenario('scenario-a', { mode: 'fixed', cardIds: [] }, 'lesson-1', 0),
          makeScenario('scenario-b', { mode: 'fixed', cardIds: [] }, 'lesson-1', 1),
          makeScenario('scenario-c', { mode: 'fixed', cardIds: [] }, 'lesson-1', 2),
        ],
      }),
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    expect(bundle.programs[0].lessons[0].lesson.scenarioIds).toEqual([
      'scenario-b',
      'scenario-a',
      'scenario-c',
    ]);
    expect(bundle.programs[0].lessons[0].scenarios.map((item) => item.scenario.id)).toEqual([
      'scenario-b',
      'scenario-a',
      'scenario-c',
    ]);
  });

  it('явный cardIds задаёт порядок, карточки по scenarioId дописываются без дублей', async () => {
    const { service } = makeService({
      bundle: makeBundle({
        lessons: [
          {
            id: 'lesson-1',
            programId: 'program-1',
            title: 'Урок',
            scenarioIds: ['scenario-1'],
            prerequisiteLessonIds: [],
            order: 0,
          },
        ],
        scenarios: [
          makeScenario('scenario-1', { mode: 'fixed', cardIds: ['card-b', 'card-a'] }, 'lesson-1'),
        ],
        cards: [
          makeCard('card-a', 'scenario-1', 0),
          makeCard('card-b', 'scenario-1', 1),
          makeCard('card-c', 'scenario-1', 2),
        ],
      }),
    });

    const bundle = await readBundle(
      (await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v3' })).blob,
    );

    const scenarioBundle = bundle.programs[0].lessons[0].scenarios[0];
    expect(scenarioBundle.scenario.cardSource).toEqual({
      mode: 'fixed',
      cardIds: ['card-b', 'card-a', 'card-c'],
    });
    expect(scenarioBundle.cards.map((item) => item.card.id)).toEqual([
      'card-b',
      'card-a',
      'card-c',
    ]);
  });

  it('числовые backend-ID работают через API-догрузку', async () => {
    const { service } = makeService({
      bundle: {
        courses: [{ id: 4, title: 'Курс' }],
        programs: [{ id: 5, title: 'Программа', courseId: 4 }],
        lessons: [{ id: 6, title: 'Урок', programId: 5, scenarioIds: [] }],
        scenarios: [],
        cards: [],
      },
      scenariosByLesson: {
        '6': [
          {
            id: 7,
            title: 'Сценарий',
            description: '',
            authorId: 'system',
            published: true,
            updatedAt: '2026-01-01T00:00:00.000Z',
            lessonId: 6,
            cardSource: { mode: 'fixed', cardIds: [8] },
          },
        ],
      },
      cardsById: { '8': makeCard('8', '7') },
    });

    const bundle = await readBundle(
      (
        await service.exportEntityJson('course', '4', {
          scope: { ...scope, id: '4' },
          bundleVersion: 'v3',
        })
      ).blob,
    );

    expect(bundle.course.id).toBe('4');
    expect(bundle.programs[0].program.id).toBe('5');
    expect(bundle.programs[0].lessons[0].lesson.scenarioIds).toEqual(['7']);
    expect(bundle.programs[0].lessons[0].scenarios[0].scenario.id).toBe('7');
    expect(bundle.programs[0].lessons[0].scenarios[0].cards[0].card.id).toBe('8');
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });

  it('по умолчанию экспортирует v4: formatVersion 4 и нет ID-полей', async () => {
    const { service } = makeService({
      bundle: makeBundle({
        lessons: [
          {
            id: 'lesson-1',
            programId: 'program-1',
            title: 'Урок',
            scenarioIds: ['scenario-1'],
            prerequisiteLessonIds: [],
            order: 0,
          },
        ],
        scenarios: [makeScenario('scenario-1', { mode: 'fixed', cardIds: ['card-1'] }, 'lesson-1')],
        cards: [makeCard('card-1', 'scenario-1', 0)],
      }),
    });

    const v4 = JSON.parse(
      await (
        await service.exportEntityJson('course', 'course-1', { scope, bundleVersion: 'v4' })
      ).blob.text(),
    ) as Record<string, unknown>;

    expect(v4['formatVersion']).toBe(4);
    expect(v4['root']).toMatchObject({ kind: 'course', ref: 'c0' });
    expect(v4['stats']).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });

    const course = v4['course'] as Record<string, unknown>;
    const program = (course['programs'] as Record<string, unknown>[])[0];
    const lesson = (program['lessons'] as Record<string, unknown>[])[0];
    const scenario = (lesson['scenarios'] as Record<string, unknown>[])[0];
    const card = (scenario['cards'] as Record<string, unknown>[])[0];

    expect(course['ref']).toBe('c0');
    expect(program['ref']).toBe('p0');
    expect(lesson['ref']).toBe('p0/l0');
    expect(scenario['ref']).toBe('p0/l0/s0');
    expect(card['ref']).toBe('p0/l0/s0/c0');
    expect(scenario['cardSource']).toEqual({ mode: 'fixed' });
    expect(hasIdField(v4)).toBe(false);
  });

  it('v5: GUI-сценарии (bundle.scenarios пуст, lesson.scenarioIds пуст) не теряются', async () => {
    // Backend v5-экспорт строит дерево по `lesson.scenarioIds`, который не
    // обновляется для сценариев, созданных через GUI. Локальная сборка v5
    // обязана брать их из `/scenarios/by-lesson/:id`.
    const scenario = makeScenario('scenario-1', { mode: 'fixed', cardIds: ['card-1'] }, 'lesson-1');
    const { service, scenariosApi } = makeService({
      bundle: makeBundle(),
      scenariosByLesson: { 'lesson-1': [scenario] },
      scenariosById: { 'scenario-1': scenario },
      cardsById: { 'card-1': makeCard('card-1', 'scenario-1') },
    });

    const result = await service.exportEntityJson('course', 'course-1', {
      scope,
      bundleVersion: 'v5',
    });
    const v5 = JSON.parse(await result.blob.text()) as Record<string, unknown>;

    expect(scenariosApi['getByLessonId']).toHaveBeenCalledWith('lesson-1');
    expect(v5['formatVersion']).toBe(5);
    expect(v5['stats']).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });

    const course = v5['course'] as Record<string, unknown>;
    const program = (course['programs'] as Record<string, unknown>[])[0];
    const lesson = (program['lessons'] as Record<string, unknown>[])[0];
    const scenarios = lesson['scenarios'] as Record<string, unknown>[];

    expect(scenarios).toHaveLength(1);
    expect(scenarios[0]['cards'] as unknown[]).toHaveLength(1);
  });

  it('bundle недоступен: иерархия догружается через getById + by-program', async () => {
    const scenario = makeScenario('scenario-1', { mode: 'fixed', cardIds: ['card-1'] }, 'lesson-1');
    const { service } = makeService({
      bundle: {},
      coursesApi: {
        getBundle: vi.fn(async () => {
          throw new Error('404 Not Found');
        }),
        getById: vi.fn(async () => ({
          id: 'course-1',
          title: 'Курс',
          languagePair: { known: 'ru', learning: 'en' },
          // `/courses/:id` программ не отдаёт — они догружаются by-course.
          programs: [],
        })),
      },
      programsApi: {
        getByCourse: vi.fn(async () => [
          {
            id: 'program-1',
            title: 'Программа',
            courseId: 'course-1',
            lessonIds: ['lesson-1'],
            lessons: [
              {
                id: 'lesson-1',
                programId: 'program-1',
                title: 'Урок',
                scenarioIds: [],
              },
            ],
          },
        ]),
      },
      scenariosByLesson: { 'lesson-1': [scenario] },
      scenariosById: { 'scenario-1': scenario },
      cardsById: { 'card-1': makeCard('card-1', 'scenario-1') },
    });

    const result = await service.exportEntityJson('course', 'course-1', {
      scope,
      bundleVersion: 'v5',
    });
    const v5 = JSON.parse(await result.blob.text()) as Record<string, unknown>;

    expect(v5['stats']).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
    const course = v5['course'] as Record<string, unknown>;
    const program = (course['programs'] as Record<string, unknown>[])[0];
    const lesson = (program['lessons'] as Record<string, unknown>[])[0];
    expect(lesson['scenarios'] as unknown[]).toHaveLength(1);
  });
});
