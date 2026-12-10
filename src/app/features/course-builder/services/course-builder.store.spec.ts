import { vi } from 'vitest';

import { TestBed } from '@angular/core/testing';

import type { CourseWithPrograms } from '../../../entities/course/model';
import { CourseSearchService, CoursesApiService } from '../../../entities/course';
import { LanguagePairIdResolver } from '../../../entities/language-pair';
import { UserStore } from '../../../entities/user/model/user.store';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { CourseBuilderStore } from './course-builder.store';
import { ExportService } from '../../../shared/export/services/export.service';

const TEST_USER_ID = 'local-user';

describe('CourseBuilderStore', () => {
  let store: CourseBuilderStore;

  const mockCourseSearchService = {
    search: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    resolveCourseIdForWrite: vi.fn(async (courseId: string) => courseId),
    clearGetByIdCache: vi.fn(),
  };

  const mockPairIdResolver = {
    resolveIds: vi.fn(async () => [7, 11]),
  };

  const mockExportService = {
    export: vi.fn(),
    exportCoursePdf: vi.fn(),
  };

  const mockCoursesApi = {
    getBundle: vi.fn(),
    getById: vi.fn(),
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();

    TestBed.configureTestingModule({
      providers: [
        CourseBuilderStore,
        { provide: CourseSearchService, useValue: mockCourseSearchService },
        { provide: ExportService, useValue: mockExportService },
        { provide: LanguagePairIdResolver, useValue: mockPairIdResolver },
        { provide: CoursesApiService, useValue: mockCoursesApi },
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        UserStore,
        {
          provide: AuthStore,
          useValue: {
            user: vi.fn(() => ({ id: TEST_USER_ID, displayName: '', email: '', roles: [] })),
          },
        },
      ],
    });

    store = TestBed.inject(CourseBuilderStore);
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should load course index with languagePairIds for all user pairs', async () => {
    mockCourseSearchService.search.mockResolvedValue({
      items: [
        {
          id: 'c1',
          title: 'Test course',
          authorId: 'local-user',
          programCount: 2,
          published: false,
          updatedAt: '2026-01-01T00:00:00.000Z',
          languagePairSummary: 'Russian → English',
          knownLanguage: 'ru',
          learningLanguage: 'en',
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    await store.loadList();

    expect(store.indexItems().length).toBe(1);
    expect(store.indexItems()[0].title).toBe('Test course');
    expect(mockCourseSearchService.search).toHaveBeenCalledWith(
      expect.objectContaining({ languagePairIds: [7, 11], scope: 'all' }),
    );
  });

  it('should omit the pair filter when no pairs resolve to backend IDs', async () => {
    mockPairIdResolver.resolveIds.mockResolvedValue([]);
    mockCourseSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    await store.loadList();

    const criteria = mockCourseSearchService.search.mock.calls[0][0];
    expect(criteria).not.toHaveProperty('languagePairIds');
    expect(criteria).not.toHaveProperty('knownLanguage');
    expect(criteria).not.toHaveProperty('learningLanguage');
  });

  it('should set error message when loading list fails', async () => {
    mockCourseSearchService.search.mockRejectedValue(new Error('Server error'));

    await store.loadList();

    expect(store.error()).toBe('Не удалось загрузить список курсов');
    expect(store.loading()).toBe(false);
  });

  it('should set loading to true while loading', async () => {
    let resolveFn: ((value: unknown) => void) | undefined;
    const promise = new Promise<unknown>((resolve) => {
      resolveFn = resolve;
    });

    mockCourseSearchService.search.mockReturnValue(
      promise as ReturnType<typeof mockCourseSearchService.search>,
    );

    const loadPromise = store.loadList();

    expect(store.loading()).toBe(true);

    resolveFn!({ items: [], totalItems: 0 });
    await loadPromise;

    expect(store.loading()).toBe(false);
  });

  it('should set list query and reset page index', () => {
    store.setListQuery('my search');
    expect(store.listQuery()).toBe('my search');
    expect(store.pageIndex()).toBe(0);
  });

  it('should set list scope and reset page index', () => {
    store.setListScope('all');
    expect(store.listScope()).toBe('all');
    expect(store.pageIndex()).toBe(0);
  });

  it('should set page parameters', () => {
    store.setPage(3, 20);
    expect(store.pageIndex()).toBe(3);
    expect(store.pageSize()).toBe(20);
  });

  it('should enter create mode and reset editor state', () => {
    store.startCreate();
    expect(store.editorMode()).toBe('create');
    expect(store.editingCourseId()).toBeNull();
    expect(store.editingCourse()).toBeNull();
    expect(store.error()).toBeNull();
  });

  it('should enter edit mode and load course', async () => {
    mockCourseSearchService.getById.mockResolvedValue({
      id: 'c1',
      title: 'Editable Course',
      authorId: 'local-user',
      description: 'Test course',
      programs: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await store.startEdit('c1');

    expect(store.editorMode()).toBe('edit');
    expect(store.editingCourseId()).toBe('c1');
    expect(store.editingCourse()?.title).toBe('Editable Course');
  });

  it('should set error when loading course fails', async () => {
    mockCourseSearchService.getById.mockRejectedValue(new Error('Not found'));

    await store.startEdit('missing-id');

    expect(store.error()).toBe('Не удалось загрузить курс');
    expect(store.editorLoading()).toBe(false);
  });

  it('should cancel editing and return to list mode', () => {
    store.editingCourseId.set('c1');
    store.editingCourse.set({} as CourseWithPrograms);
    store.editorMode.set('edit');
    store.error.set('some error');

    store.cancelEdit();

    expect(store.editorMode()).toBe('list');
    expect(store.editingCourseId()).toBeNull();
    expect(store.editingCourse()).toBeNull();
    expect(store.error()).toBeNull();
  });

  it('should compute isReadOnly as false when no course is being edited', () => {
    store.editingCourse.set(null);
    expect(store.isReadOnly()).toBe(false);
  });

  it('should compute isReadOnly as false when user is the author', async () => {
    mockCourseSearchService.getById.mockResolvedValue({
      id: 'c1',
      title: 'My Course',
      authorId: 'local-user',
      description: '',
      programs: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
    });

    await store.startEdit('c1');
    expect(store.isReadOnly()).toBe(false);
  });

  it('should compute isReadOnly as true when user is not the author', async () => {
    mockCourseSearchService.getById.mockResolvedValue({
      id: 'c1',
      title: 'Other Course',
      authorId: 'other-user',
      description: '',
      programs: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
    });

    await store.startEdit('c1');
    expect(store.isReadOnly()).toBe(true);
  });

  it('should return false when course title is empty', async () => {
    const result = await store.createCourse({
      title: '',
      description: '',
      published: false,
      authoring: { idea: '', status: 'draft', lastError: null },
      programs: [
        {
          clientId: 'lc-1',
          title: 'Lesson 1',
          description: '',
          lessons: [
            {
              clientId: 'l-1',
              title: 'Scenario 1',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
            },
          ],
          order: 0,
        },
      ],
    });

    expect(result).toBe(false);
    expect(store.error()).toBe('Укажите название каталога');
  });

  it('should not update course when read-only', async () => {
    store.editingCourse.set({
      id: 'c1',
      title: 'Old Title',
      authorId: 'other-author',
      description: '',
      programs: [],
      programIds: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
      authoring: { idea: '', status: 'draft', lastError: null },
    } as CourseWithPrograms);

    const result = await store.updateCourse('c1', {
      title: 'Updated',
      description: '',
      published: false,
      authoring: { idea: '', status: 'draft', lastError: null },
      programs: [
        {
          clientId: 'lc-1',
          title: 'Lesson 1',
          description: '',
          lessons: [
            {
              clientId: 'l-1',
              title: 'Scenario 1',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
            },
          ],
          order: 0,
        },
      ],
    });

    expect(result).toBe(false);
    expect(store.error()).toBe('Нельзя изменять чужой курс');
    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
  });

  it('should delete own course successfully', async () => {
    store.indexItems.set([
      {
        id: 'c1',
        title: 'My Course',
        authorId: 'local-user',
        programCount: 1,
        published: false,
        updatedAt: '',
        languagePairSummary: 'Russian → English',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);

    mockCourseSearchService.delete.mockResolvedValue(undefined);
    mockCourseSearchService.search.mockResolvedValue({ items: [], totalItems: 0 });

    await store.deleteCourse('c1');

    expect(mockCourseSearchService.delete).toHaveBeenCalledWith('c1');
  });

  it('should not delete another user course', async () => {
    store.indexItems.set([
      {
        id: 'c1',
        title: 'Other Course',
        authorId: 'other-user',
        programCount: 1,
        published: false,
        updatedAt: '',
        languagePairSummary: 'Russian → English',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);

    await store.deleteCourse('c1');

    expect(store.error()).toBe('Нельзя удалять чужой курс');
    expect(mockCourseSearchService.delete).not.toHaveBeenCalled();
  });

  it('should cancel editing when the edited course is deleted', async () => {
    store.indexItems.set([
      {
        id: 'c1',
        title: 'My Course',
        authorId: 'local-user',
        programCount: 1,
        published: false,
        updatedAt: '',
        languagePairSummary: 'Russian → English',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);
    store.editingCourseId.set('c1');

    mockCourseSearchService.delete.mockResolvedValue(undefined);
    mockCourseSearchService.search.mockResolvedValue({ items: [], totalItems: 0 });

    await store.deleteCourse('c1');

    expect(store.editorMode()).toBe('list');
    expect(store.editingCourseId()).toBeNull();
  });

  it('falls back to getById when the bundle does not include the course', async () => {
    mockCoursesApi.getBundle.mockResolvedValue({
      courses: [],
      programs: [],
      lessons: [],
      scenarios: [],
      cards: [],
    });
    mockCoursesApi.getById.mockResolvedValue({
      id: 'c1',
      title: 'My Course',
      description: '',
      authorId: 'local-user',
      programIds: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
    });

    await store.exportCourseBundle('c1');

    expect(mockCoursesApi.getById).toHaveBeenCalledWith('c1');
  });

  it('should return null when course not found in bundle export', async () => {
    store.indexItems.set([]);
    mockCoursesApi.getBundle.mockRejectedValue(new Error('Курс не найден'));

    const result = await store.exportCourseBundle('nonexistent');

    expect(result).toBeNull();
    expect(store.exportError()).toContain('не найден');
  });

  it('should export PDF for own course', async () => {
    store.indexItems.set([
      {
        id: 'c1',
        title: 'My Course',
        authorId: 'local-user',
        programCount: 1,
        published: false,
        updatedAt: '',
        languagePairSummary: 'Russian → English',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);

    mockExportService.exportCoursePdf.mockResolvedValue(undefined);

    const result = await store.exportPdf('c1', true);

    expect(result).toBe(true);
    expect(mockExportService.exportCoursePdf).toHaveBeenCalled();
  });

  it('should not export PDF for another user course', async () => {
    store.indexItems.set([
      {
        id: 'c1',
        title: 'Other Course',
        authorId: 'other-user',
        programCount: 1,
        published: false,
        updatedAt: '',
        languagePairSummary: 'Russian → English',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);

    const result = await store.exportPdf('c1', true);

    expect(result).toBe(false);
    expect(store.exportError()).toBe('Нельзя экспортировать чужой курс');
    expect(mockExportService.exportCoursePdf).not.toHaveBeenCalled();
  });

  it('should create course successfully and reload list', async () => {
    mockCourseSearchService.create.mockResolvedValue({
      id: 'c-new',
      title: 'New Course',
      authorId: 'local-user',
      description: '',
      programs: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
    });

    mockCourseSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    const result = await store.createCourse({
      title: 'New Course',
      description: 'A new course',
      published: false,
      authoring: { idea: 'My idea', status: 'draft', lastError: null },
      programs: [
        {
          clientId: 'lc-1',
          title: 'Lesson 1',
          description: '',
          lessons: [
            {
              clientId: 'l-1',
              title: 'Scenario 1',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
            },
          ],
          order: 0,
        },
      ],
    });

    expect(result).toBe(true);
    expect(store.editorMode()).toBe('list');
    expect(mockCourseSearchService.create).toHaveBeenCalled();
    expect(mockCourseSearchService.search).toHaveBeenCalled();
  });

  it('should update course successfully and reload list', async () => {
    store.editingCourse.set({
      id: 'c1',
      title: 'Old Title',
      authorId: 'local-user',
      description: '',
      programs: [],
      programIds: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
    } as CourseWithPrograms);

    mockCourseSearchService.update.mockResolvedValue({
      id: 'c1',
      title: 'Updated Title',
      authorId: 'local-user',
      description: '',
      programs: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
      authoring: { idea: '', status: 'draft', lastError: null },
    });

    mockCourseSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    const result = await store.updateCourse('c1', {
      title: 'Updated',
      description: '',
      published: false,
      authoring: { idea: '', status: 'draft', lastError: null },
      programs: [
        {
          clientId: 'lc-1',
          title: 'Lesson 1',
          description: '',
          lessons: [
            {
              clientId: 'l-1',
              title: 'Scenario 1',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
            },
          ],
          order: 0,
        },
      ],
    });

    expect(result).toBe(true);
    expect(store.editorMode()).toBe('list');
    expect(mockCourseSearchService.update).toHaveBeenCalled();
  });

  it('should filter empty prerequisite lesson IDs during normalization', async () => {
    mockCourseSearchService.create.mockResolvedValue({
      id: 'c-new',
      title: 'Clean IDs Course',
      authorId: 'local-user',
      description: '',
      programs: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
    });

    mockCourseSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    await store.createCourse({
      title: 'Clean IDs Course',
      description: '',
      published: false,
      authoring: { idea: '', status: 'draft', lastError: null },
      programs: [
        {
          clientId: 'lc-1',
          title: 'Lesson 1',
          description: '',
          lessons: [
            {
              clientId: 'l-1',
              title: 'Scenario 1',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: ['', '  ', 'valid-id'],
              order: 0,
            },
          ],
          order: 0,
        },
      ],
    });

    expect(mockCourseSearchService.create).toHaveBeenCalled();
  });

  it('should handle export bundle failure with error message', async () => {
    mockCoursesApi.getBundle.mockRejectedValue(new Error('Course not found in bundle'));

    const result = await store.exportCourseBundle('c1');

    expect(result).toBeNull();
    expect(store.exportError()).toContain('Ошибка при экспорте курса');
  });

  it('should set export error on PDF export failure', async () => {
    store.indexItems.set([
      {
        id: 'c1',
        title: 'My Course',
        authorId: 'local-user',
        programCount: 1,
        published: false,
        updatedAt: '',
        languagePairSummary: 'Russian → English',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);

    mockExportService.exportCoursePdf.mockRejectedValue(new Error('Export failed'));

    const result = await store.exportPdf('c1', false);

    expect(result).toBe(false);
    expect(store.exportError()).toBe('Ошибка при экспорте в PDF');
  });

  it('should handle create course API failure', async () => {
    mockCourseSearchService.create.mockRejectedValue(new Error('API error'));

    const result = await store.createCourse({
      title: 'Failing Course',
      description: '',
      published: false,
      authoring: { idea: '', status: 'draft', lastError: null },
      programs: [
        {
          clientId: 'lc-1',
          title: 'Lesson 1',
          description: '',
          lessons: [
            {
              clientId: 'l-1',
              title: 'Scenario 1',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
            },
          ],
          order: 0,
        },
      ],
    });

    expect(result).toBe(false);
    expect(store.error()).toBe('Не удалось создать курс');
  });

  it('should handle update course API failure', async () => {
    store.editingCourse.set({
      id: 'c1',
      title: 'Old Title',
      authorId: 'local-user',
      description: '',
      programs: [],
      programIds: [],
      published: false,
      languagePair: { known: 'ru', learning: 'en' },
      updatedAt: '',
    } as CourseWithPrograms);

    mockCourseSearchService.update.mockRejectedValue(new Error('API error'));

    const result = await store.updateCourse('c1', {
      title: 'Updated',
      description: '',
      published: false,
      authoring: { idea: '', status: 'draft', lastError: null },
      programs: [
        {
          clientId: 'lc-1',
          title: 'Lesson 1',
          description: '',
          lessons: [
            {
              clientId: 'l-1',
              title: 'Scenario 1',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
            },
          ],
          order: 0,
        },
      ],
    });

    expect(result).toBe(false);
    expect(store.error()).toBe('Не удалось сохранить курс');
  });

  it('should handle delete course API failure', async () => {
    store.indexItems.set([
      {
        id: 'c1',
        title: 'My Course',
        authorId: 'local-user',
        programCount: 1,
        published: false,
        updatedAt: '',
        languagePairSummary: 'Russian → English',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);

    mockCourseSearchService.delete.mockRejectedValue(new Error('Delete failed'));

    await store.deleteCourse('c1');

    expect(store.error()).toBe('Не удалось удалить курс');
  });

  // ── Import tests ──

  it('should import valid v2 bundle', async () => {
    const v2Bundle = JSON.stringify({
      formatVersion: 2,
      exportedAt: new Date().toISOString(),
      course: {
        id: 'c-import',
        title: 'Imported Course',
        description: '',
        slug: 'imported',
        programIds: ['p-1'],
        published: false,
        authorId: 'local-user',
        authoring: {
          status: 'draft',
          idea: '',
          ideaUpdatedAt: '',
          materializedAt: null,
          lastError: null,
        },
      },
      programs: [
        {
          program: { id: 'p-1', title: 'Program 1', description: '', lessonIds: ['l-1'], order: 0 },
          order: 0,
          lessons: [
            {
              lesson: {
                id: 'l-1',
                title: 'Lesson 1',
                description: '',
                scenarioIds: ['s-1'],
                prerequisiteLessonIds: [],
                order: 0,
              },
              order: 0,
              scenarios: [
                {
                  scenario: {
                    id: 's-1',
                    title: 'Scenario 1',
                    description: '',
                    cardSource: { mode: 'fixed' as const, cardIds: ['card-1'] },
                    published: true,
                    order: 0,
                  },
                  order: 0,
                  cards: [
                    {
                      card: {
                        id: 'card-1',
                        type: 'flip' as const,
                        stimulus: 'Stimulus',
                        response: 'Response',
                        order: 0,
                      },
                      order: 0,
                      meta: { hints: [], tags: [] },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    const result = await store.importCourseBundle(v2Bundle);

    expect(result).toBe(true);
    const overlay = JSON.parse(localStorage.getItem('lingua-code.user-content.v1') || '{}');
    expect(overlay.courses).toHaveProperty('c-import');
    expect(overlay.programs).toHaveProperty('p-1');
    expect(overlay.lessons).toHaveProperty('l-1');
    expect(overlay.scenarios).toHaveProperty('s-1');
    expect(overlay.cards).toHaveProperty('card-1');
  });

  it('should reject invalid JSON', async () => {
    const result = await store.importCourseBundle('not-json-at-all');

    expect(result).toBe(false);
    expect(store.exportError()).toBe('Некорректный JSON формат');
  });

  it('should reject invalid bundle format', async () => {
    const result = await store.importCourseBundle(JSON.stringify({ formatVersion: 99 }));

    expect(result).toBe(false);
    expect(store.exportError()).toContain('не прошёл валидацию');
  });

  it('should patch overlay correctly on import', async () => {
    // Pre-populate overlay
    localStorage.setItem(
      'lingua-code.user-content.v1',
      JSON.stringify({
        version: 1,
        courses: {
          'c-existing': {
            id: 'c-existing',
            title: 'Existing',
            slug: 'existing',
            programIds: [],
            published: false,
            authorId: 'local-user',
            authoring: {
              status: 'draft',
              idea: '',
              ideaUpdatedAt: '',
              materializedAt: null,
              lastError: null,
            },
          },
        },
        programs: {},
        lessons: {},
        scenarios: {},
        cards: {},
        cardIndexMeta: {},
        deletedSystemIds: {},
      }),
    );

    const v2Bundle = JSON.stringify({
      formatVersion: 2,
      exportedAt: new Date().toISOString(),
      course: {
        id: 'c-new',
        title: 'New Imported',
        description: '',
        slug: 'new-imported',
        programIds: [],
        published: false,
        authorId: 'local-user',
        authoring: {
          status: 'draft',
          idea: '',
          ideaUpdatedAt: '',
          materializedAt: null,
          lastError: null,
        },
      },
      programs: [],
    });

    const result = await store.importCourseBundle(v2Bundle);

    expect(result).toBe(true);
    const overlay = JSON.parse(localStorage.getItem('lingua-code.user-content.v1') || '{}');
    // Existing course should still be present
    expect(overlay.courses).toHaveProperty('c-existing');
    // New course should be added
    expect(overlay.courses).toHaveProperty('c-new');
  });
});
