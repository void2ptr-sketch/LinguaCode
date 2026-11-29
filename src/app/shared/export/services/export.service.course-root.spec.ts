/**
 * Регрессия: course-root JSON v3 экспорт с числовыми ID из backend bundle.
 *
 * @remarks
 * `GET /courses/:id/bundle` возвращает `CourseExportBundle`, где `id`,
 * `courseId`, `programId`, `lessonId`, `scenarioId` — integer (см. OpenAPI).
 * Проводник контента передаёт `node.id` как строку (`'4'`). Раньше строгое
 * сравнение `entity.id === id` отбрасывало корень и v3-трансформер бросал
 * `Root course(4) is required for v3 export`.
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

type CourseBundle = Record<string, unknown>;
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

/** Собирает ExportService с моками API-сервисов. */
function makeService(bundle: CourseBundle): {
  service: ExportService;
  coursesApi: Record<string, MockFn>;
} {
  const coursesApi = {
    getBundle: vi.fn(async () => bundle),
    getById: vi.fn(),
  };

  TestBed.configureTestingModule({
    providers: [
      ExportService,
      { provide: AppLoggerService, useValue: { info: vi.fn(), error: vi.fn(), debug: vi.fn() } },
      { provide: ErrorToastService, useValue: { show: vi.fn() } },
      { provide: CoursesApiService, useValue: coursesApi },
      { provide: ProgramsApiService, useValue: { getById: vi.fn() } },
      { provide: LessonsApiService, useValue: { getById: vi.fn() } },
      { provide: ScenariosApiService, useValue: { getById: vi.fn() } },
      { provide: CardsApiService, useValue: { getById: vi.fn() } },
    ],
  });

  const service = TestBed.inject(ExportService);
  // downloadBlob использует DOM/URL.createObjectURL — для unit-теста не нужен.
  vi.spyOn(
    service as unknown as { downloadBlob: (blob: Blob, fileName: string) => void },
    'downloadBlob',
  ).mockImplementation(() => undefined);

  return { service, coursesApi: coursesApi as unknown as Record<string, MockFn> };
}

/** Собирает backend-подобный bundle: все ID — числа. */
function makeNumericBundle(courseId: number | string): CourseBundle {
  return {
    courses: [{ id: courseId, title: 'Курс', slug: 'course-4' }],
    programs: [{ id: 5, title: 'Программа', courseId }],
    lessons: [{ id: 6, title: 'Урок', programId: 5, scenarioIds: [7] }],
    scenarios: [
      {
        id: 7,
        title: 'Сценарий',
        cardSource: { mode: 'fixed', cardIds: [8] },
      },
    ],
    cards: [{ id: 8, kind: 'flip', title: 'Карточка', scenarioId: 7 }],
    cardIndexMeta: {},
  };
}

/** Извлекает JSON из Blob результата. */
async function readBundle(blob: Blob): Promise<CourseBundleV3> {
  return JSON.parse(await blob.text()) as CourseBundleV3;
}

describe('ExportService — course-root JSON v3 с числовыми backend ID', () => {
  beforeAll(() => {
    registerRealAdapters();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const scope: ExportScope = { kind: 'course', id: '4', title: 'Курс' };

  it('course id = 4 (number), node id = "4" (string) — экспорт не падает', async () => {
    const { service, coursesApi } = makeService(makeNumericBundle(4));

    const result = await service.exportEntityJson('course', '4', { scope, bundleVersion: 'v3' });
    const bundle = await readBundle(result.blob);

    expect(coursesApi['getBundle']).toHaveBeenCalledWith('4');
    expect(bundle.formatVersion).toBe(3);
    expect(bundle.root).toMatchObject({ kind: 'course', id: '4', courseId: '4' });
    expect(bundle.scope.id).toBe('4');
    expect(bundle.course.id).toBe('4');
    expect(bundle.programs).toHaveLength(1);
    expect(bundle.programs[0].program.id).toBe('5');
    expect(bundle.programs[0].lessons).toHaveLength(1);
    expect(bundle.programs[0].lessons[0].lesson.id).toBe('6');
    expect(bundle.programs[0].lessons[0].scenarios).toHaveLength(1);
    expect(bundle.programs[0].lessons[0].scenarios[0].scenario.id).toBe('7');
    expect(bundle.programs[0].lessons[0].scenarios[0].cards).toHaveLength(1);
    expect(bundle.programs[0].lessons[0].scenarios[0].cards[0].card.id).toBe('8');
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });

  it('course id = "4" (string), node id = "4" (string) — экспорт не падает', async () => {
    const { service } = makeService(makeNumericBundle('4'));

    const result = await service.exportEntityJson('course', '4', { scope, bundleVersion: 'v3' });
    const bundle = await readBundle(result.blob);

    expect(bundle.root).toMatchObject({ kind: 'course', id: '4', courseId: '4' });
    expect(bundle.course.id).toBe('4');
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });

  it('course id = 4 (number), node id = 4 (number) — экспорт не падает', async () => {
    const { service, coursesApi } = makeService(makeNumericBundle(4));

    const result = await service.exportEntityJson('course', 4 as unknown as string, {
      scope,
      bundleVersion: 'v3',
    });
    const bundle = await readBundle(result.blob);

    expect(coursesApi['getBundle']).toHaveBeenCalledWith(4);
    expect(bundle.root).toMatchObject({ kind: 'course', id: '4', courseId: '4' });
    expect(bundle.course.id).toBe('4');
    expect(bundle.stats).toEqual({ programs: 1, lessons: 1, scenarios: 1, cards: 1 });
  });

  it('v4 сохраняет course.authoringIdea/requiredTier/author из backend bundle', async () => {
    const createdAt = '2026-11-11T13:00:01.749727Z';
    const bundle = makeNumericBundle(4);
    bundle['courses'] = [
      {
        id: 4,
        title: 'Язык Perl',
        slug: 'course-ru-perl-interview',
        description: 'Описание курса',
        authorId: 2,
        languagePairId: 6,
        languagePair: { known: 'ru', learning: 'perl' },
        published: true,
        requiredTier: 'FREE',
        practiceSettings: '{"mode":"guided","allowDifficultyFilter":false}',
        authoringStatus: 'materialized',
        authoringIdea: '# Идея программы',
        ideaUpdatedAt: createdAt,
        createdAt,
        updatedAt: createdAt,
        author: { id: 2, login: 'author@linguacode.com' },
        programIds: [5],
      },
    ];

    const { service } = makeService(bundle);
    const result = await service.exportEntityJson('course', '4', { scope, bundleVersion: 'v4' });
    const v4 = JSON.parse(await result.blob.text()) as Record<string, unknown>;
    const course = v4['course'] as Record<string, unknown>;

    expect(course['authoringIdea']).toBe('# Идея программы');
    expect(course['ideaUpdatedAt']).toBe(createdAt);
    expect(course['requiredTier']).toBe('FREE');
    expect(course['createdAt']).toBe(createdAt);
    expect(course['updatedAt']).toBe(createdAt);
    expect(course['slug']).toBe('course-ru-perl-interview');
    expect(course['practiceSettings']).toEqual({
      mode: 'guided',
      allowDifficultyFilter: false,
    });
    expect(course['author']).toEqual({ login: 'author@linguacode.com' });
    expect(v4['sourceAuthor']).toEqual({ login: 'author@linguacode.com' });
  });
});
