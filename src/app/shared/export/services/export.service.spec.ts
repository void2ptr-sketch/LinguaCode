/**
 * Спецификация сбора поддерева ExportService.fetchAllEntities().
 *
 * @remarks
 * Проверяет, что для не-course корней загружается полный набор зависимостей:
 * сценарии мержатся из `getByLessonId` и `getByIdBatch`, карточки — из
 * `cardSource.cardIds`, а критериальные сценарии не роняют экспорт.
 */

import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ExportCancelledError, ExportService } from './export.service';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { CoursesApiService } from '../../../entities/course/api/courses-api.service';
import { ProgramsApiService } from '../../../entities/program/api/programs-api.service';
import { LessonsApiService } from '../../../entities/lesson/api/lessons-api.service';
import { ScenariosApiService } from '../../../entities/scenario/api/scenarios-api.service';
import { CardsApiService } from '../../../entities/card/api/cards-api.service';
import { saveCardIndexMetaOverrides } from '../../../entities/card/storage/card-index-meta.storage';
import type { ExportScope } from '../types';

type Fetched = Record<string, readonly unknown[]>;
type FetchAll = (
  kind: 'card' | 'scenario' | 'lesson' | 'program' | 'course',
  id: string,
  scope?: ExportScope,
) => Promise<Fetched>;

/** Достаёт ID из коллекции извлечённых сущностей. */
function ids(entities: readonly unknown[] | undefined): string[] {
  return (entities ?? []).map((entity) => String((entity as { id: string }).id));
}

function makeService(overrides: {
  programsApi?: Record<string, unknown>;
  lessonsApi?: Record<string, unknown>;
  scenariosApi?: Record<string, unknown>;
  cardsApi?: Record<string, unknown>;
  coursesApi?: Record<string, unknown>;
}): { service: ExportService; mocks: Record<string, Record<string, ReturnType<typeof vi.fn>>> } {
  const programsApi = {
    getById: vi.fn(),
    ...overrides.programsApi,
  };
  const lessonsApi = {
    getById: vi.fn(),
    getByProgramId: vi.fn(),
    ...overrides.lessonsApi,
  };
  const scenariosApi = {
    getById: vi.fn(),
    getByIdBatch: vi.fn(async () => []),
    getByLessonId: vi.fn(async () => []),
    ...overrides.scenariosApi,
  };
  const cardsApi = {
    getById: vi.fn(),
    getByIds: vi.fn(async () => []),
    ...overrides.cardsApi,
  };
  const coursesApi = {
    getBundle: vi.fn(),
    getById: vi.fn(),
    ...overrides.coursesApi,
  };

  TestBed.configureTestingModule({
    providers: [
      ExportService,
      {
        provide: AppLoggerService,
        useValue: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
      },
      { provide: ErrorToastService, useValue: { show: vi.fn() } },
      { provide: CoursesApiService, useValue: coursesApi },
      { provide: ProgramsApiService, useValue: programsApi },
      { provide: LessonsApiService, useValue: lessonsApi },
      { provide: ScenariosApiService, useValue: scenariosApi },
      { provide: CardsApiService, useValue: cardsApi },
    ],
  });

  return {
    service: TestBed.inject(ExportService),
    mocks: {
      programsApi: programsApi as unknown as Record<string, ReturnType<typeof vi.fn>>,
      lessonsApi: lessonsApi as unknown as Record<string, ReturnType<typeof vi.fn>>,
      scenariosApi: scenariosApi as unknown as Record<string, ReturnType<typeof vi.fn>>,
      cardsApi: cardsApi as unknown as Record<string, ReturnType<typeof vi.fn>>,
      coursesApi: coursesApi as unknown as Record<string, ReturnType<typeof vi.fn>>,
    },
  };
}

describe('ExportService.fetchAllEntities — scoped subtree', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('program: мержит getByLessonId + getByIdBatch и собирает карточки', async () => {
    const course = { id: 'course-1', title: 'Course', programIds: ['program-1'] };
    const program = {
      id: 'program-1',
      title: 'Program',
      courseId: 'course-1',
      lessonIds: ['lesson-1'],
    };
    const lesson = { id: 'lesson-1', title: 'Lesson', scenarioIds: ['scenario-1'] };
    const scenario1 = {
      id: 'scenario-1',
      title: 'Scenario 1',
      cardSource: { mode: 'fixed', cardIds: ['card-1'] },
    };
    const scenario2 = {
      id: 'scenario-2',
      title: 'Scenario 2 (GUI)',
      cardSource: { mode: 'snapshot', cardIds: ['card-2'], criteria: {}, frozenAt: '' },
    };
    const card1 = { id: 'card-1', kind: 'flip', title: 'Card 1' };
    const card2 = { id: 'card-2', kind: 'flip', title: 'Card 2' };

    const { service, mocks } = makeService({
      programsApi: { getById: vi.fn(async () => program) },
      lessonsApi: { getByProgramId: vi.fn(async () => [lesson]) },
      scenariosApi: {
        getByLessonId: vi.fn(async () => [scenario1, scenario2]),
        getByIdBatch: vi.fn(async () => [scenario1]),
      },
      cardsApi: { getByIds: vi.fn(async () => [card1, card2]) },
      coursesApi: { getById: vi.fn(async () => course) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'program',
      'program-1',
    );

    expect(ids(result['program'])).toEqual(['program-1']);
    expect(ids(result['lesson'])).toEqual(['lesson-1']);
    // getByLessonId даёт GUI-сценарий, getByIdBatch — сценарий из lesson.scenarioIds.
    expect(ids(result['scenario'])).toEqual(['scenario-1', 'scenario-2']);
    expect(ids(result['card'])).toEqual(['card-1', 'card-2']);
    expect(ids(result['course'])).toEqual(['course-1']);
    expect(mocks['scenariosApi']['getByLessonId']).toHaveBeenCalledWith('lesson-1');
    expect(mocks['scenariosApi']['getByIdBatch']).toHaveBeenCalledWith(['scenario-1']);
    expect(mocks['cardsApi']['getByIds']).toHaveBeenCalledWith(['card-1', 'card-2']);
    expect(mocks['coursesApi']['getById']).toHaveBeenCalledWith('course-1');
  });

  it('lesson: включает корневой урок и объединённые сценарии', async () => {
    const lesson = {
      id: 'lesson-1',
      title: 'Lesson',
      programId: 'program-1',
      scenarioIds: ['scenario-1'],
    };
    const program = { id: 'program-1', title: 'Program', courseId: 'course-1' };
    const course = { id: 'course-1', title: 'Course', programIds: ['program-1'] };
    const scenario1 = {
      id: 'scenario-1',
      title: 'Scenario 1',
      cardSource: { mode: 'fixed', cardIds: ['card-1'] },
    };
    const scenario2 = {
      id: 'scenario-2',
      title: 'Scenario 2 (GUI)',
      cardSource: { mode: 'fixed', cardIds: ['card-2'] },
    };
    const card1 = { id: 'card-1', kind: 'flip', title: 'Card 1' };
    const card2 = { id: 'card-2', kind: 'flip', title: 'Card 2' };

    const { service } = makeService({
      lessonsApi: { getById: vi.fn(async () => lesson) },
      scenariosApi: {
        getByLessonId: vi.fn(async () => [scenario1, scenario2]),
        getByIdBatch: vi.fn(async () => [scenario1]),
      },
      cardsApi: { getByIds: vi.fn(async () => [card1, card2]) },
      programsApi: { getById: vi.fn(async () => program) },
      coursesApi: { getById: vi.fn(async () => course) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'lesson',
      'lesson-1',
    );

    expect(ids(result['lesson'])).toEqual(['lesson-1']);
    expect(ids(result['scenario'])).toEqual(['scenario-1', 'scenario-2']);
    expect(ids(result['card'])).toEqual(['card-1', 'card-2']);
    expect(ids(result['program'])).toEqual(['program-1']);
    expect(ids(result['course'])).toEqual(['course-1']);
  });

  it('scenario: criteria-сценарий не даёт карточек и не бросает', async () => {
    const scenario = {
      id: 'scenario-1',
      title: 'Criteria scenario',
      cardSource: { mode: 'criteria', criteria: {}, limit: 10 },
    };

    const { service, mocks } = makeService({
      scenariosApi: { getById: vi.fn(async () => scenario) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'scenario',
      'scenario-1',
    );

    expect(ids(result['scenario'])).toEqual(['scenario-1']);
    expect(result['card']).toEqual([]);
    expect(mocks['cardsApi']['getByIds']).not.toHaveBeenCalled();
  });

  it('card: нормализует корневую карточку в коллекцию', async () => {
    const card = { id: 'card-1', kind: 'flip', title: 'Card 1' };

    const { service } = makeService({
      cardsApi: { getById: vi.fn(async () => card) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'card',
      'card-1',
    );

    expect(ids(result['card'])).toEqual(['card-1']);
  });

  it('course: сохраняет warnings бандла для UI экспорта', async () => {
    const bundle = {
      courses: [{ id: 'course-1', title: 'Course', programIds: [] }],
      programs: [],
      lessons: [],
      scenarios: [],
      cards: [],
      warnings: [{ code: 'COURSE_LANGUAGE_PAIR_MISSING', courseId: 1 }],
    };

    const { service } = makeService({
      coursesApi: { getBundle: vi.fn(async () => bundle) },
    });

    await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'course',
      'course-1',
    );

    expect(service.warnings()).toEqual([{ code: 'COURSE_LANGUAGE_PAIR_MISSING', courseId: 1 }]);
  });
});

describe('ExportService — ancestors, options, metadata', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('course root не загружает предков', async () => {
    const bundle = {
      courses: [{ id: 'course-1', title: 'Course', programIds: [] }],
      programs: [],
      lessons: [],
      scenarios: [],
      cards: [],
      cardIndexMeta: {},
    };
    const { service, mocks } = makeService({
      coursesApi: { getBundle: vi.fn(async () => bundle) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'course',
      'course-1',
    );

    expect(ids(result['course'])).toEqual(['course-1']);
    expect(mocks['coursesApi']['getById']).not.toHaveBeenCalled();
  });

  it('course root: сохраняет курс с числовым backend-ID в коллекции', async () => {
    const bundle = {
      courses: [{ id: 4, title: 'Course', programIds: [5] }],
      programs: [{ id: 5, title: 'Program', courseId: 4 }],
      lessons: [],
      scenarios: [],
      cards: [],
      cardIndexMeta: {},
    };
    const { service } = makeService({
      coursesApi: { getBundle: vi.fn(async () => bundle) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'course',
      '4',
    );

    expect(ids(result['course'])).toEqual(['4']);
    expect(ids(result['program'])).toEqual(['5']);
  });

  it('lesson: загружает program + course и убирает вложенные коллекции', async () => {
    const lesson = {
      id: 'lesson-1',
      programId: 'program-1',
      title: 'Lesson',
      scenarioIds: [],
    };
    const program = {
      id: 'program-1',
      courseId: 'course-1',
      title: 'Program',
      lessons: [{ id: 'lesson-1' }],
    };
    const course = {
      id: 'course-1',
      title: 'Course',
      programIds: ['program-1'],
      programs: [{ id: 'program-1' }],
    };
    const { service, mocks } = makeService({
      lessonsApi: { getById: vi.fn(async () => lesson) },
      programsApi: { getById: vi.fn(async () => program) },
      coursesApi: { getById: vi.fn(async () => course) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'lesson',
      'lesson-1',
    );

    expect(ids(result['program'])).toEqual(['program-1']);
    expect(ids(result['course'])).toEqual(['course-1']);
    expect((result['program'][0] as { lessons?: unknown }).lessons).toBeUndefined();
    expect((result['course'][0] as { programs?: unknown }).programs).toBeUndefined();
    expect(mocks['programsApi']['getById']).toHaveBeenCalledWith('program-1');
    expect(mocks['coursesApi']['getById']).toHaveBeenCalledWith('course-1');
  });

  it('scenario: загружает lesson + program + course', async () => {
    const scenario = {
      id: 'scenario-1',
      lessonId: 'lesson-1',
      title: 'Scenario',
      cardSource: { mode: 'criteria', criteria: {} },
    };
    const lesson = { id: 'lesson-1', programId: 'program-1', title: 'Lesson' };
    const program = { id: 'program-1', courseId: 'course-1', title: 'Program' };
    const course = { id: 'course-1', title: 'Course', programIds: ['program-1'] };
    const { service } = makeService({
      scenariosApi: { getById: vi.fn(async () => scenario) },
      lessonsApi: { getById: vi.fn(async () => lesson) },
      programsApi: { getById: vi.fn(async () => program) },
      coursesApi: { getById: vi.fn(async () => course) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'scenario',
      'scenario-1',
    );

    expect(ids(result['lesson'])).toEqual(['lesson-1']);
    expect(ids(result['program'])).toEqual(['program-1']);
    expect(ids(result['course'])).toEqual(['course-1']);
  });

  it('card: загружает scenario + lesson + program + course', async () => {
    const card = { id: 'card-1', kind: 'flip', title: 'Card', scenarioId: 'scenario-1' };
    const scenario = { id: 'scenario-1', lessonId: 'lesson-1', title: 'Scenario' };
    const lesson = { id: 'lesson-1', programId: 'program-1', title: 'Lesson' };
    const program = { id: 'program-1', courseId: 'course-1', title: 'Program' };
    const course = { id: 'course-1', title: 'Course', programIds: ['program-1'] };
    const { service } = makeService({
      cardsApi: { getById: vi.fn(async () => card) },
      scenariosApi: { getById: vi.fn(async () => scenario) },
      lessonsApi: { getById: vi.fn(async () => lesson) },
      programsApi: { getById: vi.fn(async () => program) },
      coursesApi: { getById: vi.fn(async () => course) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'card',
      'card-1',
    );

    expect(ids(result['card'])).toEqual(['card-1']);
    expect(ids(result['scenario'])).toEqual(['scenario-1']);
    expect(ids(result['lesson'])).toEqual(['lesson-1']);
    expect(ids(result['program'])).toEqual(['program-1']);
    expect(ids(result['course'])).toEqual(['course-1']);
  });

  it('использует scope.ancestors как fallback для ID предка', async () => {
    const program = { id: 'program-1', title: 'Program', lessonIds: [] };
    const course = { id: 'course-from-scope', title: 'Course' };
    const { service, mocks } = makeService({
      programsApi: { getById: vi.fn(async () => program) },
      coursesApi: { getById: vi.fn(async () => course) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'program',
      'program-1',
      {
        kind: 'program',
        id: 'program-1',
        title: 'Program',
        ancestors: { course: { id: 'course-from-scope', title: 'Course' } },
      },
    );

    expect(mocks['coursesApi']['getById']).toHaveBeenCalledWith('course-from-scope');
    expect(ids(result['course'])).toEqual(['course-from-scope']);
  });

  it('мержит card.meta > bundle.cardIndexMeta > локальный overlay', async () => {
    saveCardIndexMetaOverrides({
      'card-1': { pinyin: 'local', tones: [1], difficulty: 'beginner' },
    });
    const bundle = {
      courses: [{ id: 'course-1', title: 'Course', programIds: [] }],
      programs: [],
      lessons: [],
      scenarios: [],
      cards: [{ id: 'card-1', kind: 'flip', title: 'Card', meta: { pinyin: 'card' } }],
      cardIndexMeta: { 'card-1': { pinyin: 'bundle', tones: [2], tags: ['x'] } },
    };
    const { service } = makeService({
      coursesApi: { getBundle: vi.fn(async () => bundle) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'course',
      'course-1',
    );
    const card = result['card'][0] as { meta: Record<string, unknown> };

    expect(card.meta).toEqual({
      pinyin: 'card',
      tones: [2],
      tags: ['x'],
      difficulty: 'beginner',
    });
  });

  it('нормализует отсутствующие pinyin/tones в null', async () => {
    const bundle = {
      courses: [{ id: 'course-1', title: 'Course', programIds: [] }],
      programs: [],
      lessons: [],
      scenarios: [],
      cards: [{ id: 'card-1', kind: 'flip', title: 'Card' }],
      cardIndexMeta: {},
    };
    const { service } = makeService({
      coursesApi: { getBundle: vi.fn(async () => bundle) },
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'course',
      'course-1',
    );
    const card = result['card'][0] as { meta: Record<string, unknown> };

    expect(card.meta).toEqual({ pinyin: null, tones: null });
  });

  it('exportEntityJson: нормализует строковую версию и по умолчанию v5', async () => {
    const { service } = makeService({});
    const exportSpy = vi.spyOn(service, 'export').mockResolvedValue({
      format: 'json',
      blob: new Blob(),
      fileName: 'x.json',
    });

    await service.exportEntityJson('course', 'course-1');
    expect(exportSpy).toHaveBeenLastCalledWith('course', 'course-1', 'json', {
      bundleVersion: 'v5',
    });

    await service.exportEntityJson('lesson', 'lesson-1', 'v2');
    expect(exportSpy).toHaveBeenLastCalledWith('lesson', 'lesson-1', 'json', {
      bundleVersion: 'v2',
    });

    const scope: ExportScope = { kind: 'lesson', id: 'lesson-1', title: 'Lesson' };
    await service.exportEntityJson('lesson', 'lesson-1', { scope, sourceAuthorId: 'u1' });
    expect(exportSpy).toHaveBeenLastCalledWith('lesson', 'lesson-1', 'json', {
      scope,
      sourceAuthorId: 'u1',
      bundleVersion: 'v5',
    });
  });

  it('exportEntityJson: явный v3 сохраняется (обратная совместимость)', async () => {
    const { service } = makeService({});
    const exportSpy = vi.spyOn(service, 'export').mockResolvedValue({
      format: 'json',
      blob: new Blob(),
      fileName: 'x.json',
    });

    await service.exportEntityJson('course', 'course-1', 'v3');
    expect(exportSpy).toHaveBeenLastCalledWith('course', 'course-1', 'json', {
      bundleVersion: 'v3',
    });
  });

  it('exportCourseJson: по умолчанию v4, явная версия сохраняется', async () => {
    const { service } = makeService({});
    const exportSpy = vi.spyOn(service, 'export').mockResolvedValue({
      format: 'json',
      blob: new Blob(),
      fileName: 'x.json',
    });

    await service.exportCourseJson('course-1');
    expect(exportSpy).toHaveBeenLastCalledWith('course', 'course-1', 'json', {
      bundleVersion: 'v4',
    });

    await service.exportCourseJson('course-1', 'v1');
    expect(exportSpy).toHaveBeenLastCalledWith('course', 'course-1', 'json', {
      bundleVersion: 'v1',
    });

    await service.exportCourseJson('course-1', 'v3');
    expect(exportSpy).toHaveBeenLastCalledWith('course', 'course-1', 'json', {
      bundleVersion: 'v3',
    });
  });

  it('downloadBlob: anchor остаётся в DOM на момент click и удаляется отложенно', () => {
    vi.useFakeTimers();
    const { service } = makeService({});

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      // Синхронное удаление anchor до/во время click отменяет загрузку
      // в Safari/Firefox — диалог сохранения не появляется.
      expect(document.body.contains(this)).toBe(true);
    });

    try {
      (service as unknown as { downloadBlob: (blob: Blob, fileName: string) => void }).downloadBlob(
        new Blob(['{}'], { type: 'application/json' }),
        'course-v5.json',
      );

      expect(createUrlSpy).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(document.querySelector('a[download="course-v5.json"]')).not.toBeNull();
      expect(revokeUrlSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1000);

      expect(document.querySelector('a[download="course-v5.json"]')).toBeNull();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:test');
    } finally {
      clickSpy.mockRestore();
      revokeUrlSpy.mockRestore();
      createUrlSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it('acquireSaveHandle: открывает нативный диалог с именем из scope для PDF', async () => {
    const { service } = makeService({});
    const handle = { createWritable: vi.fn() };
    const picker = vi.fn().mockResolvedValue(handle);
    (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker = picker;

    try {
      const result = await (
        service as unknown as {
          acquireSaveHandle: (format: string, options: Record<string, unknown>) => Promise<unknown>;
        }
      ).acquireSaveHandle('pdf', {
        scope: { kind: 'program', id: 'p1', title: 'Программа «Основы»' },
      });

      expect(result).toBe(handle);
      expect(picker).toHaveBeenCalledWith(
        expect.objectContaining({ suggestedName: 'Программа «Основы».pdf' }),
      );
    } finally {
      delete (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    }
  });

  it('acquireSaveHandle: открывает нативный диалог для JSON с .json-типом', async () => {
    const { service } = makeService({});
    const handle = { createWritable: vi.fn() };
    const picker = vi.fn().mockResolvedValue(handle);
    (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker = picker;

    try {
      const result = await (
        service as unknown as {
          acquireSaveHandle: (format: string, options: Record<string, unknown>) => Promise<unknown>;
        }
      ).acquireSaveHandle('json', {
        scope: { kind: 'lesson', id: 'l1', title: 'Урок «Основы»' },
      });

      expect(result).toBe(handle);
      expect(picker).toHaveBeenCalledWith(
        expect.objectContaining({
          suggestedName: 'Урок «Основы».json',
          types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
        }),
      );
    } finally {
      delete (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    }
  });

  it('acquireSaveHandle: отмена пользователем бросает ExportCancelledError', async () => {
    const { service } = makeService({});
    (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' }));

    try {
      await expect(
        (
          service as unknown as {
            acquireSaveHandle: (
              format: string,
              options: Record<string, unknown>,
            ) => Promise<unknown>;
          }
        ).acquireSaveHandle('pdf', { scope: { kind: 'program', id: 'p1', title: 'P' } }),
      ).rejects.toBeInstanceOf(ExportCancelledError);
    } finally {
      delete (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    }
  });

  it('saveResult: пишет Blob в выбранный handle без anchor-загрузки', async () => {
    const { service } = makeService({});
    const write = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const handle = { createWritable: vi.fn().mockResolvedValue({ write, close }) };
    const downloadSpy = vi
      .spyOn(service as unknown as { downloadBlob: (b: Blob, f: string) => void }, 'downloadBlob')
      .mockImplementation(() => undefined);

    const blob = new Blob(['%PDF'], { type: 'application/pdf' });
    await (
      service as unknown as {
        saveResult: (h: unknown, b: Blob, f: string) => Promise<void>;
      }
    ).saveResult(handle, blob, 'program.pdf');

    expect(write).toHaveBeenCalledWith(blob);
    expect(close).toHaveBeenCalled();
    expect(downloadSpy).not.toHaveBeenCalled();
  });

  it('v5 JSON: скачивает Blob и завершает прогресс', async () => {
    const { service } = makeService({});
    const blob = new Blob(['{}'], { type: 'application/json' });

    vi.spyOn(
      service as unknown as {
        exportV5Json: (
          kind: string,
          id: string,
          options: Record<string, unknown>,
        ) => Promise<{ format: 'json'; blob: Blob; fileName: string }>;
      },
      'exportV5Json',
    ).mockResolvedValue({ format: 'json', blob, fileName: 'course-Course-v5.json' });

    const downloadSpy = vi
      .spyOn(service as unknown as { downloadBlob: (b: Blob, f: string) => void }, 'downloadBlob')
      .mockImplementation(() => undefined);

    const result = await service.export('course', 'course-1', 'json', { bundleVersion: 'v5' });

    expect(downloadSpy).toHaveBeenCalledWith(blob, 'course-Course-v5.json');
    expect(result.fileName).toBe('course-Course-v5.json');
    expect(service.progress().percent).toBe(100);
    expect(service.progress().status).toBe('completed');
    expect(service.loading()).toBe(false);
  });

  it('SCORM: выгружает ZIP-Blob и сохраняет файл с расширением .zip', async () => {
    const { service } = makeService({});
    const blob = new Blob(['PK'], { type: 'application/zip' });

    const scorm = (
      service as unknown as {
        scormExportService: { exportZip: (id: string) => Promise<Blob> };
      }
    ).scormExportService;
    const exportZipSpy = vi.spyOn(scorm, 'exportZip').mockResolvedValue(blob);

    const downloadSpy = vi
      .spyOn(service as unknown as { downloadBlob: (b: Blob, f: string) => void }, 'downloadBlob')
      .mockImplementation(() => undefined);

    const result = await service.exportScorm('course', 'course-1', {
      scope: { kind: 'course', id: 'course-1', title: 'Course' },
    });

    expect(exportZipSpy).toHaveBeenCalledWith('course-1');
    expect(downloadSpy).toHaveBeenCalledWith(blob, 'Course-scorm.zip');
    expect(result.format).toBe('zip');
    expect(result.fileName).toBe('Course-scorm.zip');
    expect(service.progress().percent).toBe(100);
  });
});
