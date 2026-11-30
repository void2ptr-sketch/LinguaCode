import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { of } from 'rxjs';

import type { CourseBundleV4 } from '../../../entities/course/utils/course-bundle.types';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { LanguagePairsApiService } from '../../../entities/language-pair/api/language-pairs-api.service';
import { ContentAccessService } from '../../api/generated/content-access';
import { ContentImportApiService } from './content-import-api.service';
import { ImportService } from './import.service';

function makeBundle(): CourseBundleV4 {
  return {
    formatVersion: 4,
    exportedAt: '2026-11-21T00:00:00.000Z',
    sourceAuthor: { login: 'author-1' },
    scope: {
      kind: 'course',
      ref: 'c0',
      title: 'Course 1',
      path: [{ kind: 'course', ref: 'c0', title: 'Course 1' }],
      ancestors: [],
    },
    root: { kind: 'course', ref: 'c0', title: 'Course 1' },
    course: {
      ref: 'c0',
      slug: 'course-1',
      title: 'Course 1',
      description: 'Course description',
      languagePair: { known: 'ru', learning: 'en' },
      published: true,
      programs: [
        {
          ref: 'p0',
          title: 'Program 1',
          description: 'Program description',
          published: true,
          lessons: [
            {
              ref: 'p0/l0',
              title: 'Lesson 1',
              description: 'Lesson description',
              published: true,
              scenarios: [
                {
                  ref: 'p0/l0/s0',
                  title: 'Scenario 1',
                  description: 'Scenario description',
                  published: true,
                  cardSource: { mode: 'fixed' },
                  cards: [
                    {
                      ref: 'p0/l0/s0/c0',
                      slug: 'card-1',
                      kind: 'select',
                      title: 'Card 1',
                      appearance: { theme: 'azure-blue', fontSize: 'md' },
                      meta: { pinyin: null, tones: null },
                      promptKnown: 'Prompt',
                      optionsLearning: ['A', 'B'],
                      correctIndex: 0,
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

function makeFile(bundle: unknown = makeBundle()): File {
  return new File([JSON.stringify(bundle)], 'bundle.json', { type: 'application/json' });
}

describe('ImportService', () => {
  let service: ImportService;
  let contentImportApi: { import: ReturnType<typeof vi.fn> };
  let languagePairsApi: { listAll: ReturnType<typeof vi.fn> };
  let contentAccess: { contentAccessAccessible: ReturnType<typeof vi.fn> };
  let errorToast: { show: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    contentImportApi = {
      import: vi.fn(async () => ({
        version: 4,
        dryRun: true,
        rootId: 1,
        rootType: 'COURSE',
        stats: { courses: 1, programs: 1, lessons: 1, scenarios: 1, cards: 1, totalNodes: 5 },
        warnings: [],
        created: {
          course: { key: 'c0', type: 'COURSE', id: 1 },
          programs: [{ key: 'p0', type: 'PROGRAM', id: 2 }],
          lessons: [{ key: 'p0/l0', type: 'LESSON', id: 3 }],
          scenarios: [{ key: 'p0/l0/s0', type: 'SCENARIO', id: 4 }],
          cards: [{ key: 'p0/l0/s0/c0', type: 'CARD', id: 5 }],
        },
      })),
    };
    languagePairsApi = {
      listAll: vi.fn(async () => [{ id: 7, knownCode: 'ru', learningCode: 'en' }]),
    };
    contentAccess = {
      contentAccessAccessible: vi.fn(() => of({ data: [10], total: 1 })),
    };
    errorToast = { show: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        ImportService,
        { provide: ContentImportApiService, useValue: contentImportApi },
        { provide: LanguagePairsApiService, useValue: languagePairsApi },
        { provide: ContentAccessService, useValue: contentAccess },
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        { provide: ErrorToastService, useValue: errorToast },
      ],
    });

    service = TestBed.inject(ImportService);
  });

  it('previews with dryRun=true and maps backend stats', async () => {
    const preview = await service.preview(makeFile());

    expect(preview).not.toBeNull();
    expect(preview?.dryRun).toBe(true);
    expect(preview?.rootKind).toBe('course');
    expect(preview?.rootTitle).toBe('Course 1');
    expect(preview?.entityCounts).toEqual({
      course: 1,
      program: 1,
      lesson: 1,
      scenario: 1,
      card: 1,
    });
    expect(preview?.totalEntities).toBe(5);
    expect(preview?.target).toBeUndefined();
    expect(preview?.mode).toBe('create-new-course');

    const request = contentImportApi.import.mock.calls[0][0] as {
      dryRun: boolean;
      formatVersion: number;
      courses: { languagePairId?: number }[];
    };
    expect(request.dryRun).toBe(true);
    expect(request.formatVersion).toBe(4);
    expect(request.courses[0].languagePairId).toBe(7);
  });

  it('confirms with dryRun=false and returns created nodes', async () => {
    const preview = await service.preview(makeFile());
    expect(preview).not.toBeNull();

    contentImportApi.import.mockResolvedValueOnce({
      version: 4,
      dryRun: false,
      rootId: 1,
      rootType: 'COURSE',
      stats: { courses: 1, programs: 1, lessons: 1, scenarios: 1, cards: 1, totalNodes: 5 },
      warnings: [],
      created: { course: { key: 'c0', type: 'COURSE', id: 1 } },
    });

    const result = await service.confirmImport(preview!);

    expect(result.successCount).toBe(5);
    expect(result.rootId).toBe(1);
    expect(result.rootType).toBe('COURSE');
    expect(result.created?.course?.id).toBe(1);

    const confirmRequest = contentImportApi.import.mock.calls[1][0] as { dryRun: boolean };
    expect(confirmRequest.dryRun).toBe(false);
  });

  it('rejects legacy bundle versions', async () => {
    const preview = await service.preview(makeFile({ formatVersion: 2 }));

    expect(preview).toBeNull();
    expect(service.error()).toContain('только CourseBundle v4');
    expect(contentImportApi.import).not.toHaveBeenCalled();
  });

  it('rejects a target kind mismatch', async () => {
    const preview = await service.preview(makeFile(), { kind: 'program', courseId: '1' });

    expect(preview).toBeNull();
    expect(service.error()).toContain('Импорт отменён');
    expect(contentImportApi.import).not.toHaveBeenCalled();
  });

  it('checks CREATE_CHILD on the parent for attach imports', async () => {
    const allowed = await service.canImport({ kind: 'program', courseId: '10' });
    expect(allowed).toBe(true);
    expect(contentAccess.contentAccessAccessible).toHaveBeenCalledWith('COURSE', {
      permission: 'CREATE_CHILD',
      page: 0,
      size: 1000,
    });

    contentAccess.contentAccessAccessible.mockReturnValueOnce(of({ data: [], total: 0 }));
    const denied = await service.canImport({ kind: 'program', courseId: '10' });
    expect(denied).toBe(false);
  });

  it('allows course creation without an ACL check', async () => {
    await expect(service.canImport({ kind: 'course' })).resolves.toBe(true);
    expect(contentAccess.contentAccessAccessible).not.toHaveBeenCalled();
  });
});
