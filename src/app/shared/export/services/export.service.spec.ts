/**
 * Спецификация сбора поддерева ExportService.fetchAllEntities().
 *
 * @remarks
 * Проверяет, что для не-course корней загружается полный набор зависимостей:
 * сценарии мержатся из `getByLessonId` и `getByIdBatch`, карточки — из
 * `cardSource.cardIds`, а критериальные сценарии не роняют экспорт.
 */

import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { ExportService } from './export.service';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { CoursesApiService } from '../../../entities/course/api/courses-api.service';
import { ProgramsApiService } from '../../../entities/program/api/programs-api.service';
import { LessonsApiService } from '../../../entities/lesson/api/lessons-api.service';
import { ScenariosApiService } from '../../../entities/scenario/api/scenarios-api.service';
import { CardsApiService } from '../../../entities/card/api/cards-api.service';

type Fetched = Record<string, readonly unknown[]>;
type FetchAll = (
  kind: 'card' | 'scenario' | 'lesson' | 'program' | 'course',
  id: string,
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
    ...overrides.coursesApi,
  };

  TestBed.configureTestingModule({
    providers: [
      ExportService,
      { provide: AppLoggerService, useValue: { info: vi.fn(), error: vi.fn() } },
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
  it('program: мержит getByLessonId + getByIdBatch и собирает карточки', async () => {
    const program = { id: 'program-1', title: 'Program', lessonIds: ['lesson-1'] };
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
    expect(mocks['scenariosApi']['getByLessonId']).toHaveBeenCalledWith('lesson-1');
    expect(mocks['scenariosApi']['getByIdBatch']).toHaveBeenCalledWith(['scenario-1']);
    expect(mocks['cardsApi']['getByIds']).toHaveBeenCalledWith(['card-1', 'card-2']);
  });

  it('lesson: включает корневой урок и объединённые сценарии', async () => {
    const lesson = { id: 'lesson-1', title: 'Lesson', scenarioIds: ['scenario-1'] };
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
    });

    const result = await (service as unknown as { fetchAllEntities: FetchAll }).fetchAllEntities(
      'lesson',
      'lesson-1',
    );

    expect(ids(result['lesson'])).toEqual(['lesson-1']);
    expect(ids(result['scenario'])).toEqual(['scenario-1', 'scenario-2']);
    expect(ids(result['card'])).toEqual(['card-1', 'card-2']);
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
});
