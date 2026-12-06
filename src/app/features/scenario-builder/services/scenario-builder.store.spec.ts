import { vi } from 'vitest';

import { TestBed } from '@angular/core/testing';

import type { Scenario } from '../../../entities/scenario/model';
import { CardSearchService } from '../../../entities/card';
import { CourseSearchService } from '../../../entities/course';
import { ScenarioSearchService } from '../../../entities/scenario';
import { UserStore } from '../../../entities/user/model/user.store';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { ScenarioBuilderStore } from './scenario-builder.store';

const TEST_USER_ID = 'local-user';

describe('ScenarioBuilderStore', () => {
  let store: ScenarioBuilderStore;

  const mockScenarioSearchService = {
    search: vi.fn(),
    getNextOrder: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };

  const mockCardSearchService = {
    search: vi.fn(),
    getCardById: vi.fn(),
  };

  const mockCourseSearchService = {
    search: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mockScenarioSearchService.getNextOrder.mockResolvedValue(1);

    TestBed.configureTestingModule({
      providers: [
        ScenarioBuilderStore,
        { provide: ScenarioSearchService, useValue: mockScenarioSearchService },
        { provide: CardSearchService, useValue: mockCardSearchService },
        { provide: CourseSearchService, useValue: mockCourseSearchService },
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

    store = TestBed.inject(ScenarioBuilderStore);
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should load scenario index from API scoped to active pair', async () => {
    mockScenarioSearchService.search.mockResolvedValue({
      items: [
        {
          id: 's1',
          title: 'Test',
          authorId: 'local-user',
          cardSourceMode: 'fixed',
          cardSourceSummary: '1 карточек',
          published: false,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });

    await store.loadList();

    expect(store.indexItems().length).toBe(1);
    expect(store.indexItems()[0].title).toBe('Test');
    expect(mockScenarioSearchService.search).toHaveBeenCalled();
  });

  it('should set error message when loading list fails', async () => {
    mockScenarioSearchService.search.mockRejectedValue(new Error('Server error'));

    await store.loadList();

    expect(store.error()).toBe('Не удалось загрузить список сценариев');
    expect(store.loading()).toBe(false);
  });

  it('should set loading to true while loading', async () => {
    let resolveFn: ((value: unknown) => void) | undefined;
    const promise = new Promise<unknown>((resolve) => {
      resolveFn = resolve;
    });

    mockScenarioSearchService.search.mockReturnValue(
      promise as ReturnType<typeof mockScenarioSearchService.search>,
    );

    const loadPromise = store.loadList();

    expect(store.loading()).toBe(true);

    resolveFn!({ items: [], totalItems: 0 });

    await loadPromise;
    expect(store.loading()).toBe(false);
  });

  it('should load courses for the current language pair', async () => {
    mockCourseSearchService.search.mockResolvedValue({
      items: [
        {
          id: 'c1',
          title: 'Course One',
          authorId: 'local-user',
          programCount: 3,
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
          languagePairSummary: 'Русский → English',
          knownLanguage: 'ru',
          learningLanguage: 'en',
        },
      ],
      page: 0,
      pageSize: 100,
      totalItems: 1,
      totalPages: 1,
    });

    await store.loadCourses();

    expect(store.courses().length).toBe(1);
    expect(store.courses()[0].title).toBe('Course One');
  });

  it('should set empty courses array when loading fails', async () => {
    store.courses.set([
      {
        id: 'existing',
        title: 'X',
        slug: 'existing',
        authorId: 'u',
        programCount: 0,
        published: false,
        updatedAt: '',
        languagePairSummary: 'RU → EN',
        knownLanguage: 'ru',
        learningLanguage: 'en',
      },
    ]);

    mockCourseSearchService.search.mockRejectedValue(new Error('Error'));

    await store.loadCourses();

    expect(store.courses()).toEqual([]);
  });

  it('should set list query and reset page index', () => {
    store.setListQuery('test search');
    expect(store.listQuery()).toBe('test search');
    expect(store.pageIndex()).toBe(0);
  });

  it('should set list scope and reset page index', () => {
    store.setListScope('all');
    expect(store.listScope()).toBe('all');
    expect(store.pageIndex()).toBe(0);
  });

  it('should set page parameters', () => {
    store.setPage(5, 25);
    expect(store.pageIndex()).toBe(5);
    expect(store.pageSize()).toBe(25);
  });

  it('should enter create mode and reset editor state', () => {
    store.startCreate();
    expect(store.editorMode()).toBe('create');
    expect(store.editingScenarioId()).toBeNull();
    expect(store.editingScenario()).toBeNull();
    expect(store.error()).toBeNull();
  });

  // ── createDraft ──

  it('should create a draft with default language pair from userStore when no context', async () => {
    const draft = await store.createDraft();

    expect(draft.languagePairId).toBe(undefined);
    expect(draft.scenarioOrder).toBe(1);
    expect(draft.courseId).toBeUndefined();
    expect(draft.programId).toBeUndefined();
    expect(draft.lessonId).toBeUndefined();
    expect(mockScenarioSearchService.getNextOrder).toHaveBeenCalled();
  });

  it('should use the backend next order for a new scenario', async () => {
    mockScenarioSearchService.getNextOrder.mockResolvedValue(11);

    const draft = await store.createDraft({ lessonId: 'lesson-113' });

    expect(draft.scenarioOrder).toBe(11);
    expect(draft.lessonId).toBe('lesson-113');
  });

  it('should fall back to order 1 when next-order request fails', async () => {
    mockScenarioSearchService.getNextOrder.mockRejectedValue(new Error('API error'));

    const draft = await store.createDraft();

    expect(draft.scenarioOrder).toBe(1);
  });

  it('should create a draft with context language pair when provided', async () => {
    mockScenarioSearchService.getNextOrder.mockResolvedValue(3);

    const draft = await store.createDraft({
      languagePairId: 1,
      courseId: 'course-123',
      programId: 'program-456',
      lessonId: 'lesson-789',
    });

    expect(draft.languagePairId).toBe(1);
    expect(draft.courseId).toBe('course-123');
    expect(draft.programId).toBe('program-456');
    expect(draft.lessonId).toBe('lesson-789');
    expect(draft.scenarioOrder).toBe(3);
  });

  it('should create a draft with partial context (only courseId)', async () => {
    const draft = await store.createDraft({ courseId: 'course-999' });

    expect(draft.courseId).toBe('course-999');
    expect(draft.programId).toBeUndefined();
    expect(draft.lessonId).toBeUndefined();
    // languagePairId should fall back to userStore
    expect(draft.languagePairId).toBe(undefined);
  });

  it('should enter edit mode and load scenario', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable Scenario',
      authorId: 'local-user',
      description: 'Test',
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
      published: false,
      languagePairId: 1,
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await store.startEdit('s1');

    expect(store.editorMode()).toBe('edit');
    expect(store.editingScenarioId()).toBe('s1');
    expect(store.editingScenario()?.title).toBe('Editable Scenario');
  });

  it('should set error when loading scenario fails', async () => {
    mockScenarioSearchService.getById.mockRejectedValue(new Error('Not found'));

    await store.startEdit('missing-id');

    expect(store.error()).toBe('Не удалось загрузить сценарий');
    expect(store.editorLoading()).toBe(false);
  });

  it('should cancel editing and return to list mode', () => {
    store.editingScenarioId.set('s1');
    store.editingScenario.set({} as Scenario);
    store.editorMode.set('edit');
    store.error.set('some error');

    store.cancelEdit();

    expect(store.editorMode()).toBe('list');
    expect(store.editingScenarioId()).toBeNull();
    expect(store.editingScenario()).toBeNull();
    expect(store.error()).toBeNull();
  });

  it('should compute isReadOnly as false when no scenario is being edited', () => {
    store.editingScenario.set(null);
    expect(store.isReadOnly()).toBe(false);
  });

  it('should compute isReadOnly as false when user is the author', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'My Scenario',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      languagePairId: 1,
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await store.startEdit('s1');
    expect(store.isReadOnly()).toBe(false);
  });

  it('should compute isReadOnly as true when user is not the author', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Other Scenario',
      authorId: 'other-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      languagePairId: 1,
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await store.startEdit('s1');
    expect(store.isReadOnly()).toBe(true);
  });

  it('should return card title from API or fall back to cardId', async () => {
    mockCardSearchService.getCardById.mockResolvedValue({ id: 'c1', title: 'Card Title' });

    const title = await store.cardTitle('c1');
    expect(title).toBe('Card Title');
  });

  it('should fall back to cardId when card lookup fails', async () => {
    mockCardSearchService.getCardById.mockRejectedValue(new Error('Not found'));

    const title = await store.cardTitle('missing-card');
    expect(title).toBe('missing-card');
  });

  it('should validate fixed card IDs and return only valid ones', async () => {
    mockCardSearchService.getCardById
      .mockResolvedValueOnce({ id: 'c1', title: 'Card 1' })
      .mockResolvedValueOnce({ id: 'c2', title: 'Card 2' })
      .mockRejectedValueOnce(new Error('Not found'));

    const valid = await store.validateFixedCardIds(['c1', 'c2', 'missing']);
    expect(valid).toEqual(['c1', 'c2']);
  });

  it('should load and reload list when setting course filter', async () => {
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    await store.setListCourseId('course-123');

    expect(store.listCourseId()).toBe('course-123');
    expect(store.pageIndex()).toBe(0);
  });

  it('should load courses when calling load()', async () => {
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    mockCourseSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 100,
      totalItems: 0,
      totalPages: 0,
    });

    await store.load();
  });

  // ── createScenario ──

  it('should create a scenario and return it, then reload list', async () => {
    const createdScenario: Scenario = {
      id: 's-new',
      title: 'New Scenario',
      authorId: TEST_USER_ID,
      description: 'Desc',
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
      cardSourceMode: 'fixed',
      cardSourceSummary: '1 карточек',
      published: false,
      updatedAt: '2026-01-01T00:00:00.000Z',
    } as Scenario;
    mockScenarioSearchService.create.mockResolvedValue(createdScenario);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });
    mockCardSearchService.getCardById.mockResolvedValue({ id: 'c1', title: 'Card 1' });

    const result = await store.createScenario({
      title: 'New Scenario',
      description: 'Desc',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).not.toBeNull();
    expect(result?.id).toBe('s-new');
    expect(mockScenarioSearchService.create).toHaveBeenCalled();
    expect(store.editorMode()).toBe('list');
  });

  it('should return null and set error when creation fails', async () => {
    mockScenarioSearchService.create.mockRejectedValue(new Error('Conflict'));
    mockCardSearchService.getCardById.mockResolvedValue({ id: 'c1', title: 'Card 1' });

    const result = await store.createScenario({
      title: 'New Scenario',
      description: 'Desc',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).toBeNull();
    expect(store.error()).toBe('Не удалось создать сценарий');
  });

  it('should return null when draft has empty title', async () => {
    mockCardSearchService.getCardById.mockResolvedValue({ id: 'c1', title: 'Card 1' });

    const result = await store.createScenario({
      title: '   ',
      description: 'Desc',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).toBeNull();
    expect(store.error()).toBe('Укажите название сценария');
  });

  // ── updateScenario ──

  it('should update a scenario successfully', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });
    mockScenarioSearchService.update.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });
    mockCardSearchService.getCardById.mockResolvedValue({ id: 'c1', title: 'Card 1' });

    await store.startEdit('s1');

    const result = await store.updateScenario('s1', {
      title: 'Updated',
      description: 'New desc',
      languagePairId: 1,
      published: true,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).toBe(true);
    expect(mockScenarioSearchService.update).toHaveBeenCalledWith(
      's1',
      expect.objectContaining({ title: 'Updated' }),
    );
  });

  it('should return false when updating read-only scenario', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Other',
      authorId: 'other-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });

    await store.startEdit('s1');
    expect(store.isReadOnly()).toBe(true);

    const result = await store.updateScenario('s1', {
      title: 'Updated',
      description: '',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: [] },
    });

    expect(result).toBe(false);
    expect(store.error()).toBe('Нельзя изменять чужой сценарий');
  });

  it('should return false when update fails', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });
    mockScenarioSearchService.update.mockRejectedValue(new Error('Server error'));
    mockCardSearchService.getCardById.mockResolvedValue({ id: 'c1', title: 'Card 1' });

    await store.startEdit('s1');

    const result = await store.updateScenario('s1', {
      title: 'Updated',
      description: '',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).toBe(false);
    expect(store.error()).toBe('Не удалось сохранить сценарий');
  });

  // ── deleteScenario ──

  it('should delete a scenario and reload list', async () => {
    mockScenarioSearchService.delete.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    store.indexItems.set([
      {
        id: 's1',
        title: 'Mine',
        authorId: 'local-user',
        cardSourceMode: 'fixed',
        cardSourceSummary: '0 карточек',
        published: false,
        updatedAt: '',
      },
    ]);

    await store.deleteScenario('s1');

    expect(mockScenarioSearchService.delete).toHaveBeenCalledWith('s1');
  });

  it('should prevent deleting another user scenario', async () => {
    store.indexItems.set([
      {
        id: 's1',
        title: 'Other',
        authorId: 'other-user',
        cardSourceMode: 'fixed',
        cardSourceSummary: '0 карточек',
        published: false,
        updatedAt: '',
      },
    ]);

    await store.deleteScenario('s1');

    expect(mockScenarioSearchService.delete).not.toHaveBeenCalled();
    expect(store.error()).toBe('Нельзя удалять чужой сценарий');
  });

  it('should cancel edit when deleting the currently edited scenario', async () => {
    mockScenarioSearchService.delete.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    store.indexItems.set([
      {
        id: 's1',
        title: 'Mine',
        authorId: 'local-user',
        cardSourceMode: 'fixed',
        cardSourceSummary: '0 карточек',
        published: false,
        updatedAt: '',
      },
    ]);

    await store.deleteScenario('s1');

    expect(store.editorMode()).toBe('list');
    expect(store.editingScenarioId()).toBeNull();
  });

  it('should handle delete failure gracefully', async () => {
    mockScenarioSearchService.delete.mockRejectedValue(new Error('Network error'));

    store.indexItems.set([
      {
        id: 's1',
        title: 'Mine',
        authorId: 'local-user',
        cardSourceMode: 'fixed',
        cardSourceSummary: '0 карточек',
        published: false,
        updatedAt: '',
      },
    ]);

    await store.deleteScenario('s1');

    expect(store.error()).toBe('Не удалось удалить сценарий');
  });

  it('should fetch the scenario by ID when it is not in the current list (ownership bypass guard)', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's-outside',
      title: 'Foreign',
      authorId: 'other-user',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      updatedAt: '',
    });

    store.indexItems.set([]);

    await store.deleteScenario('s-outside');

    expect(mockScenarioSearchService.getById).toHaveBeenCalledWith('s-outside');
    expect(mockScenarioSearchService.delete).not.toHaveBeenCalled();
    expect(store.error()).toBe('Нельзя удалять чужой сценарий');
  });

  it('should allow deleting a scenario outside the list when the fetched author is the current user', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's-outside',
      title: 'Mine outside list',
      authorId: TEST_USER_ID,
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      updatedAt: '',
    });
    mockScenarioSearchService.delete.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    store.indexItems.set([]);

    await store.deleteScenario('s-outside');

    expect(mockScenarioSearchService.delete).toHaveBeenCalledWith('s-outside');
    expect(store.error()).toBeNull();
  });

  it('should reject deletion when the fetched scenario cannot be resolved (fail-safe)', async () => {
    mockScenarioSearchService.getById.mockRejectedValue(new Error('Not found'));

    store.indexItems.set([]);

    await store.deleteScenario('s-missing');

    expect(mockScenarioSearchService.delete).not.toHaveBeenCalled();
    expect(store.error()).toBe('Нельзя удалять чужой сценарий');
  });

  it('should validate ownership by the provided entry instead of the list page', async () => {
    mockScenarioSearchService.delete.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    store.indexItems.set([]);

    await store.deleteScenario('s-node', {
      id: 's-node',
      title: 'From tree node',
      authorId: TEST_USER_ID,
      cardSourceMode: 'fixed',
      cardSourceSummary: '0 карточек',
      published: false,
      updatedAt: '',
    });

    expect(mockScenarioSearchService.getById).not.toHaveBeenCalled();
    expect(mockScenarioSearchService.delete).toHaveBeenCalledWith('s-node');
  });

  it('should reject deletion when the provided entry belongs to another user', async () => {
    store.indexItems.set([]);

    await store.deleteScenario('s-node', {
      id: 's-node',
      title: 'Foreign from tree node',
      authorId: 'other-user',
      cardSourceMode: 'fixed',
      cardSourceSummary: '0 карточек',
      published: false,
      updatedAt: '',
    });

    expect(mockScenarioSearchService.delete).not.toHaveBeenCalled();
    expect(store.error()).toBe('Нельзя удалять чужой сценарий');
  });

  // ── buildSnapshotFromCriteria ──

  it('should return null when criteria has no filters', async () => {
    const result = await store.buildSnapshotFromCriteria({}, 10);
    expect(result).toBeNull();
    expect(store.error()).toBe('Укажите критерии перед созданием snapshot');
  });

  it('should return null when no cards match criteria', async () => {
    mockCardSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    const result = await store.buildSnapshotFromCriteria({ query: 'test' }, 10);
    expect(result).toBeNull();
    expect(store.error()).toBe('По критериям не найдено карточек');
  });

  // ── normalizeCardSource — criteria mode ──

  it('should normalize criteria card source with trimmed query', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });
    mockCardSearchService.search.mockResolvedValue({
      items: [{ id: 'c1', title: 'C1' }],
      page: 0,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1,
    });
    mockCardSearchService.getCardById.mockResolvedValue({
      id: 'c1',
      title: 'C1',
      languagePairId: '1',
    });
    mockScenarioSearchService.update.mockResolvedValue(undefined);

    await store.startEdit('s1');

    const result = await store.updateScenario('s1', {
      title: 'Criteria Scenario',
      description: '',
      languagePairId: 1,
      published: false,
      cardSource: {
        mode: 'criteria',
        criteria: {
          knownLanguage: 'ru',
          learningLanguage: 'en',
          query: '  test  ',
        },
        limit: 5,
      },
    });

    // criteria mode doesn't validate card IDs or language pair match
    expect(result).toBe(true);
    expect(mockScenarioSearchService.update).toHaveBeenCalled();
  });

  // ── normalizeCardSource — snapshot mode ──

  it('should normalize snapshot card source', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });
    mockCardSearchService.getCardById.mockResolvedValue({
      id: 'c1',
      title: 'Card 1',
      languagePairId: '1',
    });
    mockScenarioSearchService.update.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    await store.startEdit('s1');

    const result = await store.updateScenario('s1', {
      title: 'Snapshot Scenario',
      description: '',
      languagePairId: 1,
      published: false,
      cardSource: {
        mode: 'snapshot',
        cardIds: ['c1'],
        criteria: { knownLanguage: 'ru', learningLanguage: 'en' },
        frozenAt: '2026-01-01T00:00:00.000Z',
      },
    });

    expect(result).toBe(true);
  });

  // ── validateCardIdsMatchPair — mismatch ──

  it('should return error when card IDs do not match language pair', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });
    mockCardSearchService.getCardById.mockResolvedValue({
      id: 'c1',
      title: 'Card 1',
      languagePairId: '2',
    });
    mockScenarioSearchService.update.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    await store.startEdit('s1');

    const result = await store.updateScenario('s1', {
      title: 'Mismatch',
      description: '',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).toBe(false);
    expect(store.error()).toBe('Карточка c1 не соответствует курсу сценария');
  });

  it('should not reject a card when its language pair metadata is unavailable', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });
    // Card without `languagePairId` and without `knownLanguage`/`learningLanguage`
    // meta — e.g. a seeded course-bundle card. We must not infer a default pair.
    mockCardSearchService.getCardById.mockResolvedValue({ id: 'c1', title: 'Card 1' });
    mockScenarioSearchService.update.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    await store.startEdit('s1');

    const result = await store.updateScenario('s1', {
      title: 'No pair metadata',
      description: '',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).toBe(true);
    expect(mockScenarioSearchService.update).toHaveBeenCalled();
  });

  it('should accept a card whose explicit language metadata matches the scenario pair', async () => {
    mockScenarioSearchService.getById.mockResolvedValue({
      id: 's1',
      title: 'Editable',
      authorId: 'local-user',
      description: '',
      cardSource: { mode: 'fixed', cardIds: [] },
      published: false,
      languagePairId: 1,
      updatedAt: '',
    });
    mockCardSearchService.getCardById.mockResolvedValue({
      id: 'c1',
      title: 'Card 1',
      meta: { knownLanguage: 'ru', learningLanguage: 'en' },
    });
    mockScenarioSearchService.update.mockResolvedValue(undefined);
    mockScenarioSearchService.search.mockResolvedValue({
      items: [],
      page: 0,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0,
    });

    await store.startEdit('s1');

    const result = await store.updateScenario('s1', {
      title: 'Matching meta',
      description: '',
      languagePairId: 1,
      published: false,
      cardSource: { mode: 'fixed', cardIds: ['c1'] },
    });

    expect(result).toBe(true);
    expect(mockScenarioSearchService.update).toHaveBeenCalled();
  });
});
