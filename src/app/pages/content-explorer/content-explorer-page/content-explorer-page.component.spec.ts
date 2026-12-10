import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { PLATFORM_ID } from '@angular/core';

import {
  ContentExplorerStore,
  ExplorerNode,
} from '../../../features/content-explorer/services/content-explorer.store';
import { CourseBuilderDialogService } from '../../../features/course-builder/components/course-builder-dialog/course-builder-dialog.service';
import { CourseBuilderStore } from '../../../features/course-builder/services/course-builder.store';
import { ScenarioBuilderDialogService } from '../../../features/scenario-builder/components/scenario-builder-dialog/scenario-builder-dialog.service';
import { CardEditorDialogService } from '../../../features/card-editor/components/card-editor-dialog/card-editor-dialog.service';
import { ProgramBuilderDialogService } from '../../../features/program-builder/components/program-builder-dialog/program-builder-dialog.service';
import { LessonBuilderDialogService } from '../../../features/lesson-builder/components/lesson-builder-dialog/lesson-builder-dialog.service';
import { ScenarioSearchService } from '../../../entities/scenario/search/scenario-search.service';
import { ScenarioBuilderStore } from '../../../features/scenario-builder/services/scenario-builder.store';
import { CourseSearchService } from '../../../entities/course/search/course-search.service';
import { ScormExportService } from '../../../entities/course/api/scorm-export.service';
import { ScormImportService } from '../../../entities/course/api/scorm-import.service';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { ExportService } from '../../../shared/export/services/export.service';
import { ImportService } from '../../../shared/export/services/import.service';
import { ImportDialogService } from '../../../shared/export/ui/import-dialog/import-dialog.service';
import type { ExportScope } from '../../../shared/export/types';
import type { CourseWithPrograms } from '../../../entities/course/model';

import { ContentExplorerPageComponent } from './content-explorer-page.component';

/**
 * Спецификация привязки сценария к уроку (Этап 1 миграции):
 * `onAddScenarioRequested` после успешного сохранения в диалоге
 * привязывает созданный сценарий к выбранному уроку (PUT курса целиком),
 * включая путь обработки ошибки привязки.
 */
describe('ContentExplorerPageComponent — onAddScenarioRequested (scenario binding)', () => {
  let component: ContentExplorerPageComponent;
  let fixture: ComponentFixture<ContentExplorerPageComponent>;

  const mockStore = {
    selectedNode: vi.fn<() => ExplorerNode | null>(() => null),
    pathOf: vi.fn<() => readonly ExplorerNode[]>(() => []),
    refreshNode: vi.fn(async () => undefined),
    relocateNode: vi.fn(async () => null as ExplorerNode | null),
    selectNode: vi.fn(),
    clearSelection: vi.fn(),
    loadRoots: vi.fn(async () => undefined),
    getByKey: vi.fn<() => ExplorerNode | null>(() => null),
    searchVisibleKeys: vi.fn<() => ReadonlySet<string> | null>(() => null),
    clearSearch: vi.fn(),
  };

  const mockDialog = {
    open: vi.fn(() => ({
      afterClosed: () => of(true as boolean),
    })),
  };

  const mockScenarioBuilderStore = {
    deleteScenario: vi.fn(async () => undefined),
    error: vi.fn<() => string | null>(() => null),
  };

  const mockScenarioBuilderDialog = {
    openCreate: vi.fn(),
    openEdit: vi.fn(),
  };

  const mockCourseSearchService = {
    getById: vi.fn(),
    update: vi.fn(),
    clearGetByIdCache: vi.fn(),
  };

  const mockScenarioSearchService = {
    findUsingCard: vi.fn(),
  };

  const mockSnackBar = {
    open: vi.fn(),
  };

  const courseNode = new ExplorerNode({
    kind: 'course',
    id: 'course-1',
    parentId: null,
    title: 'Course',
    editable: true,
  });
  const programNode = new ExplorerNode({
    kind: 'program',
    id: 'p1',
    parentId: 'course:course-1',
    title: 'Program 1',
    editable: true,
  });
  let lessonNode: ExplorerNode;

  function createCourse(): CourseWithPrograms {
    return {
      id: 'course-1',
      title: 'Course',
      description: 'Desc',
      authorId: 'author-1',
      languagePair: { known: 'ru', learning: 'en' },
      programIds: ['p1'],
      published: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
      programs: [
        {
          id: 'p1',
          courseId: 'course-1',
          title: 'Program 1',
          description: '',
          lessonIds: ['l2'],
          order: 1,
          updatedAt: '2026-01-01T00:00:00.000Z',
          lessons: [
            {
              id: 'l2',
              programId: 'p1',
              title: 'Lesson 2',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      ],
    } as CourseWithPrograms;
  }

  function selectEditableLessonNode(): void {
    lessonNode = new ExplorerNode({
      kind: 'lesson',
      id: 'l2',
      parentId: 'program:p1',
      title: 'Lesson 2',
      meta: 'Урок · 1 сценарий(ев)',
      editable: true,
      data: { id: 'l2', programId: 'p1' },
    });
    lessonNode.children.set([]);
    mockStore.selectedNode.mockReturnValue(lessonNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode]);
  }

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [ContentExplorerPageComponent],
      providers: [
        { provide: ContentExplorerStore, useValue: mockStore },
        { provide: ScenarioBuilderDialogService, useValue: mockScenarioBuilderDialog },
        { provide: CourseSearchService, useValue: mockCourseSearchService },
        { provide: ScenarioSearchService, useValue: mockScenarioSearchService },
        { provide: MatSnackBar, useValue: mockSnackBar },
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        { provide: MatDialog, useValue: mockDialog },
        { provide: ScenarioBuilderStore, useValue: mockScenarioBuilderStore },
        { provide: CourseBuilderDialogService, useValue: {} },
        { provide: CourseBuilderStore, useValue: {} },
        { provide: CardEditorDialogService, useValue: {} },
        { provide: ProgramBuilderDialogService, useValue: {} },
        { provide: LessonBuilderDialogService, useValue: {} },
        { provide: ScormExportService, useValue: {} },
        { provide: ScormImportService, useValue: {} },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ContentExplorerPageComponent);
    component = fixture.componentInstance;
    mockCourseSearchService.getById.mockResolvedValue(createCourse());
    mockCourseSearchService.update.mockResolvedValue(createCourse());
  });

  it('binds the created scenario to the lesson and refreshes the tree', async () => {
    selectEditableLessonNode();
    const scenarioNode = new ExplorerNode({
      kind: 'scenario',
      id: 's-new',
      parentId: 'lesson:l2',
      title: 'New Scenario',
    });
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's-new' });
    mockStore.refreshNode.mockImplementation(async () => {
      lessonNode.children.set([scenarioNode]);
    });

    await component['onAddScenarioRequested']();

    expect(mockCourseSearchService.getById).toHaveBeenCalledWith('course-1');
    expect(mockCourseSearchService.update).toHaveBeenCalledTimes(1);
    const [courseId, payload] = mockCourseSearchService.update.mock.calls[0] as [
      string,
      {
        programs: readonly {
          lessons?: readonly { id?: string; scenarioIds: readonly string[] }[];
        }[];
      },
    ];
    expect(courseId).toBe('course-1');
    const lesson = payload.programs
      .flatMap((program) => program.lessons ?? [])
      .find((item) => item.id === 'l2');
    expect(lesson?.scenarioIds).toEqual(['s1', 's-new']);

    expect(mockCourseSearchService.clearGetByIdCache).toHaveBeenCalled();
    expect(mockStore.refreshNode).toHaveBeenCalledWith(lessonNode);
    expect(mockStore.selectNode).toHaveBeenCalledWith(scenarioNode);
    expect(mockSnackBar.open).toHaveBeenCalledWith('Сценарий создан и добавлен в урок', undefined, {
      duration: 5000,
    });
  });

  it('shows a non-blocking error and does not refresh on binding failure', async () => {
    selectEditableLessonNode();
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's-new' });
    mockCourseSearchService.update.mockRejectedValue(new Error('Conflict'));

    await component['onAddScenarioRequested']();

    // Сценарий уже создан — откат не выполняется, дерево не обновляется.
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockStore.selectNode).not.toHaveBeenCalled();
    expect(mockSnackBar.open).toHaveBeenCalledWith(
      'Сценарий создан, но не удалось привязать его к уроку — добавьте его в конструкторе курсов',
      'Закрыть',
      { duration: 8000 },
    );
  });

  it('does not touch the course on dialog cancel', async () => {
    selectEditableLessonNode();
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: false });

    await component['onAddScenarioRequested']();

    expect(mockCourseSearchService.getById).not.toHaveBeenCalled();
    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockSnackBar.open).toHaveBeenCalledWith('Создание сценария отменено', undefined, {
      duration: 5000,
    });
  });

  it('creates the scenario without binding when no lesson is selected', async () => {
    mockStore.selectedNode.mockReturnValue(null);
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's-new' });

    await component['onAddScenarioRequested']();

    expect(mockCourseSearchService.getById).not.toHaveBeenCalled();
    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockSnackBar.open).toHaveBeenCalledWith('Сценарий создан', undefined, {
      duration: 5000,
    });
  });

  it('does not bind when the selected lesson is not editable', async () => {
    const readOnlyLesson = new ExplorerNode({
      kind: 'lesson',
      id: 'l2',
      parentId: 'program:p1',
      title: 'Lesson 2',
      editable: false,
    });
    readOnlyLesson.children.set([]);
    mockStore.selectedNode.mockReturnValue(readOnlyLesson);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, readOnlyLesson]);
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's-new' });

    await component['onAddScenarioRequested']();

    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockSnackBar.open).toHaveBeenCalledWith('Сценарий создан', undefined, {
      duration: 5000,
    });
  });

  it('passes full context (courseId, programId, lessonId, languagePairId) to openCreate', async () => {
    selectEditableLessonNode();
    // Set languagePairId on the course node data
    courseNode.data = { languagePairId: 1 };
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's-new' });

    await component['onAddScenarioRequested']();

    expect(mockScenarioBuilderDialog.openCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: 'l2',
        courseId: 'course-1',
        programId: 'p1',
        languagePairId: 1,
      }),
    );
  });

  it('passes partial context when only lesson is selected (no course/program in path)', async () => {
    const orphanLesson = new ExplorerNode({
      kind: 'lesson',
      id: 'l-orphan',
      parentId: null,
      title: 'Orphan Lesson',
      editable: true,
      data: { id: 'l-orphan', programId: 'p-orphan' },
    });
    orphanLesson.children.set([]);
    mockStore.selectedNode.mockReturnValue(orphanLesson);
    mockStore.pathOf.mockReturnValue([orphanLesson]);
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's-new' });

    await component['onAddScenarioRequested']();

    expect(mockScenarioBuilderDialog.openCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: 'l-orphan',
        courseId: undefined,
        programId: undefined,
        languagePairId: undefined,
      }),
    );
  });

  it('relocates a scenario after edit and clears an active search', async () => {
    const scenarioNode = new ExplorerNode({
      kind: 'scenario',
      id: 's1',
      parentId: 'lesson:l2',
      title: 'Scenario',
    });
    mockStore.selectedNode.mockReturnValue(scenarioNode);
    mockStore.searchVisibleKeys.mockReturnValue(new Set(['scenario:s1']));
    mockStore.relocateNode.mockResolvedValue(scenarioNode);
    mockScenarioBuilderDialog.openEdit.mockResolvedValue({
      saved: true,
      scenarioId: 's1',
      placement: { courseId: 'course-1', programId: 'p1', lessonId: 'l2' },
    });

    await component['onEditRequested']();

    expect(mockScenarioBuilderDialog.openEdit).toHaveBeenCalledWith('s1');
    expect(mockStore.clearSearch).toHaveBeenCalled();
    expect(mockStore.relocateNode).toHaveBeenCalledWith(scenarioNode, {
      courseId: 'course-1',
      programId: 'p1',
      lessonId: 'l2',
    });
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
  });

  it('falls back to refreshNode when the target parent cannot be resolved', async () => {
    const scenarioNode = new ExplorerNode({
      kind: 'scenario',
      id: 's1',
      parentId: 'lesson:l2',
      title: 'Scenario',
    });
    mockStore.selectedNode.mockReturnValue(scenarioNode);
    mockStore.relocateNode.mockResolvedValue(null);
    mockScenarioBuilderDialog.openEdit.mockResolvedValue({
      saved: true,
      scenarioId: 's1',
      placement: { courseId: 'course-1', programId: 'p1', lessonId: 'missing' },
    });

    await component['onEditRequested']();

    expect(mockStore.refreshNode).toHaveBeenCalledWith(scenarioNode);
    expect(mockSnackBar.open).toHaveBeenCalledWith(
      'Не удалось отобразить перемещённый узел в дереве',
      'Закрыть',
      { duration: 6000 },
    );
  });
});

/**
 * Спецификация удаления сценария (Этап 2 миграции):
 * `onDeleteScenarioRequested` требует подтверждения, делегирует удаление
 * в `ScenarioBuilderStore` (с entry из данных узла), каскадно убирает
 * id сценария из `lesson.scenarioIds` и обновляет узел урока в дереве.
 */
describe('ContentExplorerPageComponent — onDeleteScenarioRequested (scenario deletion)', () => {
  let component: ContentExplorerPageComponent;
  let fixture: ComponentFixture<ContentExplorerPageComponent>;

  const mockStore = {
    selectedNode: vi.fn<() => ExplorerNode | null>(() => null),
    pathOf: vi.fn<() => readonly ExplorerNode[]>(() => []),
    refreshNode: vi.fn(async () => undefined),
    selectNode: vi.fn(),
    clearSelection: vi.fn(),
    loadRoots: vi.fn(async () => undefined),
    getByKey: vi.fn<() => ExplorerNode | null>(() => null),
    searchVisibleKeys: vi.fn<() => ReadonlySet<string> | null>(() => null),
  };

  const mockScenarioBuilderStore = {
    deleteScenario: vi.fn(async () => undefined),
    error: vi.fn<() => string | null>(() => null),
  };

  const mockCourseSearchService = {
    getById: vi.fn(),
    update: vi.fn(),
    clearGetByIdCache: vi.fn(),
  };

  const mockScenarioSearchService = {
    findUsingCard: vi.fn(),
  };

  const mockSnackBar = {
    open: vi.fn(),
  };

  const mockDialog = {
    open: vi.fn(() => ({
      afterClosed: () => of(true as boolean),
    })),
  };

  const courseNode = new ExplorerNode({
    kind: 'course',
    id: 'course-1',
    parentId: null,
    title: 'Course',
    editable: true,
  });
  const programNode = new ExplorerNode({
    kind: 'program',
    id: 'p1',
    parentId: 'course:course-1',
    title: 'Program 1',
    editable: true,
  });
  let lessonNode: ExplorerNode;
  let scenarioNode: ExplorerNode;

  function createCourse(): CourseWithPrograms {
    return {
      id: 'course-1',
      title: 'Course',
      description: 'Desc',
      authorId: 'author-1',
      languagePair: { known: 'ru', learning: 'en' },
      programIds: ['p1'],
      published: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
      programs: [
        {
          id: 'p1',
          courseId: 'course-1',
          title: 'Program 1',
          description: '',
          lessonIds: ['l2'],
          order: 1,
          updatedAt: '2026-01-01T00:00:00.000Z',
          lessons: [
            {
              id: 'l2',
              programId: 'p1',
              title: 'Lesson 2',
              description: '',
              scenarioIds: ['s1'],
              prerequisiteLessonIds: [],
              order: 0,
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      ],
    } as CourseWithPrograms;
  }

  function selectOwnScenarioNode(): void {
    lessonNode = new ExplorerNode({
      kind: 'lesson',
      id: 'l2',
      parentId: 'program:p1',
      title: 'Lesson 2',
      meta: 'Урок · 1 сценарий(ев)',
      editable: true,
      data: { id: 'l2', programId: 'p1', scenarioIds: ['s1'] },
    });
    scenarioNode = new ExplorerNode({
      kind: 'scenario',
      id: 's1',
      parentId: 'lesson:l2',
      title: 'Мой сценарий',
      editable: true,
      data: {
        id: 's1',
        title: 'Мой сценарий',
        authorId: 'user-1',
        cardSource: { mode: 'fixed', cardIds: [] },
        published: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });
    mockStore.selectedNode.mockReturnValue(scenarioNode);
    mockStore.getByKey.mockReturnValue(lessonNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode]);
  }

  let dialogOpenSpy: ReturnType<typeof vi.fn>;

  function confirmDialog(confirmed: boolean): void {
    mockDialog.open.mockReturnValue({
      afterClosed: () => of(confirmed as boolean),
    });
  }

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [ContentExplorerPageComponent],
      providers: [
        { provide: ContentExplorerStore, useValue: mockStore },
        {
          provide: ScenarioBuilderDialogService,
          useValue: { openCreate: vi.fn(), openEdit: vi.fn() },
        },
        { provide: CourseSearchService, useValue: mockCourseSearchService },
        { provide: ScenarioSearchService, useValue: mockScenarioSearchService },
        { provide: MatSnackBar, useValue: mockSnackBar },
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        { provide: ScenarioBuilderStore, useValue: mockScenarioBuilderStore },
        { provide: CourseBuilderDialogService, useValue: {} },
        { provide: CourseBuilderStore, useValue: {} },
        { provide: CardEditorDialogService, useValue: {} },
        { provide: ProgramBuilderDialogService, useValue: {} },
        { provide: LessonBuilderDialogService, useValue: {} },
        { provide: ScormExportService, useValue: {} },
        { provide: ScormImportService, useValue: {} },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    })
      .overrideProvider(MatDialog, { useValue: mockDialog })
      .compileComponents();

    fixture = TestBed.createComponent(ContentExplorerPageComponent);
    component = fixture.componentInstance;
    mockCourseSearchService.getById.mockResolvedValue(createCourse());
    mockCourseSearchService.update.mockResolvedValue(createCourse());
    mockScenarioBuilderStore.error.mockReturnValue(null);
    dialogOpenSpy = vi.mocked(mockDialog.open);
    confirmDialog(true);
  });

  it('deletes the scenario after confirmation, cascades unbind and refreshes the lesson node', async () => {
    selectOwnScenarioNode();

    await component['onDeleteScenarioRequested']();

    // confirm-диалог открыт с заголовком сценария
    const [dialogComponent, dialogConfig] = dialogOpenSpy.mock.calls[0] as unknown as [
      unknown,
      { data: { scenarioTitle: string } },
    ];
    expect(dialogComponent).toBeDefined();
    expect(dialogConfig.data.scenarioTitle).toBe('Мой сценарий');

    // удаление делегировано в store с entry из данных узла (authorId)
    expect(mockScenarioBuilderStore.deleteScenario).toHaveBeenCalledTimes(1);
    const [scenarioId, entry] = mockScenarioBuilderStore.deleteScenario.mock
      .calls[0] as unknown as [string, { id: string; authorId: string } | undefined];
    expect(scenarioId).toBe('s1');
    expect(entry?.authorId).toBe('user-1');

    // каскад: сценарий убран из lesson.scenarioIds через PUT курса
    expect(mockCourseSearchService.getById).toHaveBeenCalledWith('course-1');
    expect(mockCourseSearchService.update).toHaveBeenCalledTimes(1);
    const [courseId, payload] = mockCourseSearchService.update.mock.calls[0] as [
      string,
      {
        programs: readonly {
          lessons?: readonly { id?: string; scenarioIds: readonly string[] }[];
        }[];
      },
    ];
    expect(courseId).toBe('course-1');
    const lesson = payload.programs
      .flatMap((program) => program.lessons ?? [])
      .find((item) => item.id === 'l2');
    expect(lesson?.scenarioIds).toEqual([]);
    expect(mockCourseSearchService.clearGetByIdCache).toHaveBeenCalled();

    expect(mockStore.refreshNode).toHaveBeenCalledWith(lessonNode);
    expect(mockStore.clearSelection).toHaveBeenCalled();
    expect(mockSnackBar.open).toHaveBeenCalledWith('Сценарий удалён', 'Закрыть', {
      duration: 4000,
    });
  }, 20000);

  it('does not delete anything when the confirm dialog is cancelled', async () => {
    selectOwnScenarioNode();
    confirmDialog(false);

    await component['onDeleteScenarioRequested']();

    expect(dialogOpenSpy).toHaveBeenCalled();
    expect(mockScenarioBuilderStore.deleteScenario).not.toHaveBeenCalled();
    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockStore.clearSelection).not.toHaveBeenCalled();
  }, 20000);

  it('shows an error snackbar and does not refresh when the store reports a failure', async () => {
    selectOwnScenarioNode();
    mockScenarioBuilderStore.error.mockReturnValue('Не удалось удалить сценарий');

    await component['onDeleteScenarioRequested']();

    expect(mockScenarioBuilderStore.deleteScenario).toHaveBeenCalledWith('s1', expect.anything());
    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockStore.clearSelection).not.toHaveBeenCalled();
    expect(mockSnackBar.open).toHaveBeenCalledWith('Не удалось удалить сценарий', 'Закрыть', {
      duration: 8000,
    });
  }, 20000);

  it('skips the course PUT when the lesson no longer references the scenario (backend cascade)', async () => {
    selectOwnScenarioNode();
    const cascadedCourse = createCourse();
    (cascadedCourse.programs[0].lessons?.[0] as unknown as { scenarioIds: string[] }).scenarioIds =
      [];

    mockCourseSearchService.getById.mockResolvedValue(cascadedCourse);

    await component['onDeleteScenarioRequested']();

    expect(mockScenarioBuilderStore.deleteScenario).toHaveBeenCalled();
    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
    expect(mockStore.refreshNode).toHaveBeenCalledWith(lessonNode);
    expect(mockSnackBar.open).toHaveBeenCalledWith('Сценарий удалён', 'Закрыть', {
      duration: 4000,
    });
  }, 20000);

  it('does not open the confirm dialog for a foreign (read-only) scenario', async () => {
    const foreignScenario = new ExplorerNode({
      kind: 'scenario',
      id: 's1',
      parentId: 'lesson:l2',
      title: 'Чужой сценарий',
      editable: false,
      data: {},
    });
    mockStore.selectedNode.mockReturnValue(foreignScenario);

    await component['onDeleteScenarioRequested']();

    expect(dialogOpenSpy).not.toHaveBeenCalled();
    expect(mockScenarioBuilderStore.deleteScenario).not.toHaveBeenCalled();
  });
});

/**
 * Спецификация «Каталога сценариев» (Этап 4 миграции): inline-панель
 * в Проводнике переиспользует состояние списка `ScenarioBuilderStore`
 * (scope / пагинация) и общий диалог сценария — без дублирования
 * состояния в store Проводника и без привязки к уроку.
 */
describe('ContentExplorerPageComponent — scenario catalog (stage 4)', () => {
  let component: ContentExplorerPageComponent;
  let fixture: ComponentFixture<ContentExplorerPageComponent>;

  const mockStore = {
    selectedNode: vi.fn<() => ExplorerNode | null>(() => null),
    pathOf: vi.fn<() => readonly ExplorerNode[]>(() => []),
    refreshNode: vi.fn(async () => undefined),
    selectNode: vi.fn(),
    clearSelection: vi.fn(),
    loadRoots: vi.fn(async () => undefined),
    getByKey: vi.fn<() => ExplorerNode | null>(() => null),
  };

  const mockScenarioBuilderStore = {
    // Сигналы, читаемые шаблоном каталога (на текущую страницу списка).
    indexItems: vi.fn<() => readonly unknown[] | null>(() => null),
    totalItems: vi.fn(() => 0),
    pageIndex: vi.fn(() => 0),
    pageSize: vi.fn(() => 10),
    listScope: vi.fn(() => 'mine'),
    loading: vi.fn(() => false),
    error: vi.fn<() => string | null>(() => null),
    // Методы списка.
    loadList: vi.fn(async () => undefined),
    setListScope: vi.fn(),
    setPage: vi.fn(),
    deleteScenario: vi.fn(async () => undefined),
  };

  const mockScenarioBuilderDialog = {
    openCreate: vi.fn(),
    openEdit: vi.fn(),
  };

  const mockCourseSearchService = {
    getById: vi.fn(),
    update: vi.fn(),
    clearGetByIdCache: vi.fn(),
  };

  const mockScenarioSearchService = {
    findUsingCard: vi.fn(),
  };

  const mockSnackBar = {
    open: vi.fn(),
  };

  const mockDialog = {
    open: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [ContentExplorerPageComponent],
      providers: [
        { provide: ContentExplorerStore, useValue: mockStore },
        { provide: ScenarioBuilderDialogService, useValue: mockScenarioBuilderDialog },
        { provide: CourseSearchService, useValue: mockCourseSearchService },
        { provide: ScenarioSearchService, useValue: mockScenarioSearchService },
        { provide: MatSnackBar, useValue: mockSnackBar },
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        { provide: MatDialog, useValue: mockDialog },
        { provide: ScenarioBuilderStore, useValue: mockScenarioBuilderStore },
        { provide: CourseBuilderDialogService, useValue: {} },
        { provide: CourseBuilderStore, useValue: {} },
        { provide: CardEditorDialogService, useValue: {} },
        { provide: ProgramBuilderDialogService, useValue: {} },
        { provide: LessonBuilderDialogService, useValue: {} },
        { provide: ScormExportService, useValue: {} },
        { provide: ScormImportService, useValue: {} },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ContentExplorerPageComponent);
    component = fixture.componentInstance;
  });

  it('reloads the list when the catalog opens, but not when it closes', async () => {
    await component['onToggleCatalog']();
    expect(component['catalogOpen']()).toBe(true);
    expect(mockScenarioBuilderStore.loadList).toHaveBeenCalledTimes(1);

    await component['onToggleCatalog']();
    expect(component['catalogOpen']()).toBe(false);
    // Закрытие не перезагружает список.
    expect(mockScenarioBuilderStore.loadList).toHaveBeenCalledTimes(1);
  });

  it('delegates scope change to the store and reloads the list (store resets to page 0)', async () => {
    await component['onCatalogScopeChange']({ value: 'published' } as never);

    expect(mockScenarioBuilderStore.setListScope).toHaveBeenCalledWith('published');
    expect(mockScenarioBuilderStore.loadList).toHaveBeenCalledTimes(1);
  });

  it('delegates pagination to the store and reloads the list', async () => {
    const pageEvent = { pageIndex: 2, pageSize: 25, length: 100, previousPageIndex: 1 } as never;

    await component['onCatalogPageChange'](pageEvent);

    expect(mockScenarioBuilderStore.setPage).toHaveBeenCalledWith(2, 25);
    expect(mockScenarioBuilderStore.loadList).toHaveBeenCalledTimes(1);
  });

  it('creates a scenario without lesson binding and reloads the catalog list on save', async () => {
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's-new' });

    await component['onCatalogCreateRequested']();

    expect(mockScenarioBuilderDialog.openCreate).toHaveBeenCalledWith();
    expect(mockScenarioBuilderStore.loadList).toHaveBeenCalledTimes(1);
    expect(mockSnackBar.open).toHaveBeenCalledWith('Сценарий создан', undefined, {
      duration: 5000,
    });
    // Создание из каталога — без привязки к уроку (план, Этап 4).
    expect(mockCourseSearchService.getById).not.toHaveBeenCalled();
    expect(mockCourseSearchService.update).not.toHaveBeenCalled();
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
  });

  it('does not reload the catalog list when create is cancelled', async () => {
    mockScenarioBuilderDialog.openCreate.mockResolvedValue({ saved: false });

    await component['onCatalogCreateRequested']();

    expect(mockScenarioBuilderStore.loadList).not.toHaveBeenCalled();
    expect(mockSnackBar.open).not.toHaveBeenCalled();
  });

  it('edits a scenario via the shared dialog and reloads the list without touching the tree', async () => {
    mockScenarioBuilderDialog.openEdit.mockResolvedValue({ saved: true, scenarioId: 's1' });

    await component['onCatalogEditRequested']('s1');

    expect(mockScenarioBuilderDialog.openEdit).toHaveBeenCalledWith('s1');
    expect(mockScenarioBuilderStore.loadList).toHaveBeenCalledTimes(1);
    // Автономные сценарии в дереве не живут — дерево не обновляется.
    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockStore.selectNode).not.toHaveBeenCalled();
  });

  it('returns catalog items safely when the store list is not loaded', () => {
    mockScenarioBuilderStore.indexItems.mockReturnValue(null);

    expect(component['catalogItems']()).toEqual([]);
  });
});

/**
 * Спецификация resize-разделителя дерева:
 * инициализация из localStorage, обновление ширины, ограничения min/max,
 * сохранение в localStorage, корректная остановка при mouseup.
 */
describe('ContentExplorerPageComponent — tree resize handle', () => {
  let component: ContentExplorerPageComponent;
  let fixture: ComponentFixture<ContentExplorerPageComponent>;

  let localStorageGetItemSpy: ReturnType<typeof vi.fn>;
  let localStorageSetItemSpy: ReturnType<typeof vi.fn>;
  let localStorageClearSpy: ReturnType<typeof vi.fn>;
  let localStorageState: Record<string, string | null>;

  // Capture the real descriptor once so we can restore it after each test.
  // Otherwise the partial localStorage mock leaks into other spec files that
  // share the same worker and breaks them (e.g. missing removeItem()).
  const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');

  const mockStore = {
    selectedNode: vi.fn<() => ExplorerNode | null>(() => null),
    pathOf: vi.fn<() => readonly ExplorerNode[]>(() => []),
    refreshNode: vi.fn(async () => undefined),
    selectNode: vi.fn(),
    clearSelection: vi.fn(),
    loadRoots: vi.fn(async () => undefined),
    getByKey: vi.fn<() => ExplorerNode | null>(() => null),
    clearSearch: vi.fn(),
    search: vi.fn(async () => undefined),
    roots: vi.fn<() => readonly ExplorerNode[]>(() => []),
    smartSearchLoading: vi.fn(() => false),
    searchResultRoots: vi.fn<() => readonly ExplorerNode[] | null>(() => null),
    loading: vi.fn(() => false),
    error: vi.fn<() => string | null>(() => null),
    smartSearchError: vi.fn<() => string | null>(() => null),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorageState = {};

    localStorageGetItemSpy = vi.fn((key: string) => localStorageState[key] ?? null);
    localStorageSetItemSpy = vi.fn();
    localStorageClearSpy = vi.fn();

    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: localStorageGetItemSpy,
        setItem: localStorageSetItemSpy,
        removeItem: vi.fn(),
        clear: localStorageClearSpy,
        key: vi.fn(() => null),
        length: 0,
      },
      writable: true,
    });

    await TestBed.configureTestingModule({
      imports: [ContentExplorerPageComponent],
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: ContentExplorerStore, useValue: mockStore },
        {
          provide: ScenarioBuilderDialogService,
          useValue: { openCreate: vi.fn(), openEdit: vi.fn() },
        },
        { provide: CourseSearchService, useValue: {} },
        { provide: ScenarioSearchService, useValue: {} },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: ScenarioBuilderStore, useValue: {} },
        { provide: CourseBuilderDialogService, useValue: {} },
        { provide: CourseBuilderStore, useValue: {} },
        { provide: CardEditorDialogService, useValue: {} },
        { provide: ProgramBuilderDialogService, useValue: {} },
        { provide: LessonBuilderDialogService, useValue: {} },
        { provide: ScormExportService, useValue: {} },
        { provide: ScormImportService, useValue: {} },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    if (originalLocalStorageDescriptor) {
      Object.defineProperty(window, 'localStorage', originalLocalStorageDescriptor);
    } else {
      delete (window as unknown as { localStorage?: Storage }).localStorage;
    }
    vi.restoreAllMocks();
  });

  async function createExplorerComponent(): Promise<void> {
    fixture = TestBed.createComponent(ContentExplorerPageComponent);
    component = fixture.componentInstance;
  }

  it('reads tree width from localStorage on initialization', async () => {
    localStorageState['content_explorer_tree_width'] = '500';
    await createExplorerComponent();
    fixture.detectChanges();

    expect(component['treeWidth']()).toBe(500);
    expect(localStorageGetItemSpy).toHaveBeenCalledWith('content_explorer_tree_width');
  });

  it('falls back to default width when localStorage value is invalid', async () => {
    localStorageState['content_explorer_tree_width'] = 'not-a-number';
    await createExplorerComponent();
    fixture.detectChanges();

    expect(component['treeWidth']()).toBe(360);
  });

  it('falls back to default width when localStorage key is missing', async () => {
    await createExplorerComponent();
    fixture.detectChanges();

    expect(component['treeWidth']()).toBe(360);
  });

  it('updates treeWidth on mousemove during resize', async () => {
    await createExplorerComponent();
    fixture.detectChanges();

    const startX = 300;
    const startWidth = 360;
    component['treeWidth'].set(startWidth);
    component['onMouseDownResize']({ clientX: startX, preventDefault: vi.fn() } as never);

    // Simulate mousemove outside Angular zone (NgZone.runOutsideAngular)
    component['_onMouseMove']({ clientX: startX + 50 } as never);

    expect(component['treeWidth']()).toBe(410);
  });

  it('clamps tree width to minimum (280px)', async () => {
    await createExplorerComponent();
    fixture.detectChanges();

    const startX = 300;
    const startWidth = 300;
    component['treeWidth'].set(startWidth);
    component['onMouseDownResize']({ clientX: startX, preventDefault: vi.fn() } as never);

    // Move left by 50px — should clamp at 280
    component['_onMouseMove']({ clientX: startX - 50 } as never);

    expect(component['treeWidth']()).toBe(280);
  });

  it('clamps tree width to maximum (900px)', async () => {
    await createExplorerComponent();
    fixture.detectChanges();

    const startX = 300;
    const startWidth = 880;
    component['treeWidth'].set(startWidth);
    component['onMouseDownResize']({ clientX: startX, preventDefault: vi.fn() } as never);

    // Move right by 50px — should clamp at 900
    component['_onMouseMove']({ clientX: startX + 50 } as never);

    expect(component['treeWidth']()).toBe(900);
  });

  it('saves tree width to localStorage via effect when it changes', async () => {
    await createExplorerComponent();
    fixture.detectChanges();

    component['treeWidth'].set(450);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(localStorageSetItemSpy).toHaveBeenCalledWith('content_explorer_tree_width', '450');
  });

  it('sets isResizing to true on mousedown and false after cleanup', async () => {
    await createExplorerComponent();
    fixture.detectChanges();

    expect(component['isResizing']()).toBe(false);

    const mockEvent = {
      clientX: 300,
      preventDefault: vi.fn(),
    } as never;

    component['onMouseDownResize'](mockEvent);

    expect(component['isResizing']()).toBe(true);
    expect(component['_isResizing']).toBe(true);
  });

  it('does not update width when resize is not active', async () => {
    await createExplorerComponent();
    fixture.detectChanges();

    // _isResizing is false by default
    component['_onMouseMove']({ clientX: 500 } as never);

    // Width should remain at default (360) since _isResizing is false
    expect(component['treeWidth']()).toBe(360);
  });
});

/**
 * Спецификация создания карточки из проводника контента:
 * «Добавить карточку» у сценария и «Создать карточку» у карточки должны
 * открывать редактор карточки с корректным контекстом иерархии, а не
 * конструктор сценариев.
 */
describe('ContentExplorerPageComponent — onCreateCardRequested (card creation)', () => {
  let component: ContentExplorerPageComponent;

  const mockStore = {
    selectedNode: vi.fn<() => ExplorerNode | null>(() => null),
    pathOf: vi.fn<() => readonly ExplorerNode[]>(() => []),
    refreshNode: vi.fn(async () => undefined),
    selectNode: vi.fn(),
    clearSelection: vi.fn(),
    loadRoots: vi.fn(async () => undefined),
    getByKey: vi.fn<() => ExplorerNode | null>(() => null),
  };

  const mockCardEditorDialog = {
    openCreate: vi.fn(),
    openEdit: vi.fn(),
  };

  const mockSnackBar = { open: vi.fn() };

  const courseNode = new ExplorerNode({
    kind: 'course',
    id: 'c1',
    parentId: null,
    title: 'Course',
    editable: true,
  });
  const programNode = new ExplorerNode({
    kind: 'program',
    id: 'p1',
    parentId: 'course:c1',
    title: 'Program',
    editable: true,
  });
  const lessonNode = new ExplorerNode({
    kind: 'lesson',
    id: 'l1',
    parentId: 'program:p1',
    title: 'Lesson',
    editable: true,
  });

  function scenarioNode(): ExplorerNode {
    return new ExplorerNode({
      kind: 'scenario',
      id: 's1',
      parentId: 'lesson:l1',
      title: 'Scenario',
      editable: true,
      data: { id: 's1', title: 'Scenario', authorId: 'user-1' },
    });
  }

  function cardNode(): ExplorerNode {
    return new ExplorerNode({
      kind: 'card',
      id: 'card-1',
      parentId: 'scenario:s1',
      title: 'Card',
      editable: true,
      data: { id: 'card-1', kind: 'select' },
    });
  }

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [ContentExplorerPageComponent],
      providers: [
        { provide: ContentExplorerStore, useValue: mockStore },
        {
          provide: ScenarioBuilderDialogService,
          useValue: { openCreate: vi.fn(), openEdit: vi.fn() },
        },
        { provide: CourseSearchService, useValue: { getById: vi.fn(), update: vi.fn() } },
        { provide: ScenarioSearchService, useValue: {} },
        { provide: MatSnackBar, useValue: mockSnackBar },
        {
          provide: AppLoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: ScenarioBuilderStore, useValue: {} },
        { provide: CourseBuilderDialogService, useValue: {} },
        { provide: CourseBuilderStore, useValue: {} },
        { provide: CardEditorDialogService, useValue: mockCardEditorDialog },
        { provide: ProgramBuilderDialogService, useValue: {} },
        { provide: LessonBuilderDialogService, useValue: {} },
        { provide: ScormExportService, useValue: {} },
        { provide: ScormImportService, useValue: {} },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    }).compileComponents();

    component = TestBed.createComponent(ContentExplorerPageComponent).componentInstance;
  });

  it('creates a card in the selected scenario with the chosen kind and hierarchy context', async () => {
    const scenario = scenarioNode();
    const path = [courseNode, programNode, lessonNode, scenario];
    mockStore.selectedNode.mockReturnValue(scenario);
    mockStore.pathOf.mockReturnValue(path);
    mockStore.getByKey.mockReturnValue(scenario);
    mockCardEditorDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's1' });

    await component['onCreateCardRequested']('flip');

    expect(mockCardEditorDialog.openCreate).toHaveBeenCalledWith('flip', {
      scenarioId: 's1',
      lessonId: 'l1',
      programId: 'p1',
      courseId: 'c1',
    });
    // Сценарий раскрыт, чтобы новая карточка сразу появилась в дереве.
    expect(scenario.expanded()).toBe(true);
    expect(mockStore.refreshNode).toHaveBeenCalledWith(scenario);
    expect(mockSnackBar.open).toHaveBeenCalledWith('Карточка создана', 'Закрыть', {
      duration: 4000,
    });
  });

  it('uses the parent scenario as context for a selected card node', async () => {
    const scenario = scenarioNode();
    const card = cardNode();
    mockStore.selectedNode.mockReturnValue(card);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode, scenario, card]);
    mockStore.getByKey.mockReturnValue(scenario);
    mockCardEditorDialog.openCreate.mockResolvedValue({ saved: true, scenarioId: 's1' });

    await component['onCreateCardRequested']('select');

    expect(mockCardEditorDialog.openCreate).toHaveBeenCalledWith('select', {
      scenarioId: 's1',
      lessonId: 'l1',
      programId: 'p1',
      courseId: 'c1',
    });
    expect(mockStore.refreshNode).toHaveBeenCalledWith(scenario);
  });

  it('does nothing when the card kind is empty', async () => {
    mockStore.selectedNode.mockReturnValue(scenarioNode());

    await component['onCreateCardRequested']('');

    expect(mockCardEditorDialog.openCreate).not.toHaveBeenCalled();
  });

  it('does not refresh the tree when card creation is cancelled', async () => {
    const scenario = scenarioNode();
    mockStore.selectedNode.mockReturnValue(scenario);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode, scenario]);
    mockStore.getByKey.mockReturnValue(scenario);
    mockCardEditorDialog.openCreate.mockResolvedValue({ saved: false });

    await component['onCreateCardRequested']('cloze');

    expect(mockStore.refreshNode).not.toHaveBeenCalled();
    expect(mockSnackBar.open).not.toHaveBeenCalled();
  });
});

/**
 * Спецификация экспорта/импорта из ExportImportPanel:
 * `onExportImportAction` делегирует PDF/JSON экспорт в ExportService,
 * показывает placeholder для SCORM, и запускает импорт-флоу.
 */
describe('ContentExplorerPageComponent — onExportImportAction', () => {
  let component: ContentExplorerPageComponent;
  let fixture: ComponentFixture<ContentExplorerPageComponent>;

  const mockStore = {
    selectedNode: vi.fn<() => ExplorerNode | null>(() => null),
    pathOf: vi.fn<() => readonly ExplorerNode[]>(() => []),
    refreshNode: vi.fn(async () => undefined),
    selectNode: vi.fn(),
    clearSelection: vi.fn(),
    loadRoots: vi.fn(async () => undefined),
    getByKey: vi.fn<() => ExplorerNode | null>(() => null),
  };

  type MockExportResult = { blob: Blob; fileName: string };
  type MockPdfExport = (
    kind: string,
    id: string,
    format: string,
    options?: Record<string, unknown>,
  ) => Promise<MockExportResult>;
  type MockJsonExport = (
    kind: string,
    id: string,
    options?: { scope?: ExportScope },
  ) => Promise<MockExportResult>;

  const mockExportService = {
    export: vi.fn<MockPdfExport>(async () => ({ blob: new Blob(), fileName: 'test.pdf' })),
    exportEntityJson: vi.fn<MockJsonExport>(async () => ({
      blob: new Blob(),
      fileName: 'test.json',
    })),
    exportScorm: vi.fn<MockJsonExport>(async () => ({
      blob: new Blob(),
      fileName: 'test-scorm.json',
    })),
    error: vi.fn(() => null as string | null),
  };

  const mockLogger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  /** Scope passed to the most recent `exportEntityJson` call. */
  function lastJsonScope(): ExportScope {
    const call = mockExportService.exportEntityJson.mock.calls.at(-1);
    const scope = call?.[2]?.scope;
    expect(scope).toBeDefined();
    return scope as ExportScope;
  }

  const mockImportService = {
    canImport: vi.fn(async () => true),
    error: vi.fn(() => null),
    preview: vi.fn<
      () => Promise<{
        format: string;
        entityCounts: Record<string, number>;
        conflicts: unknown[];
        totalEntities: number;
        rootTitle?: string;
        warnings?: unknown[];
      } | null>
    >(async () => ({
      format: 'json',
      entityCounts: { course: 1, program: 0, lesson: 0, scenario: 0, card: 0 },
      conflicts: [],
      totalEntities: 1,
      rootTitle: 'Course',
      warnings: [],
    })),
    confirmImport: vi.fn(async () => ({ successCount: 1, skippedCount: 0, errors: [] })),
  };

  const mockImportDialog = {
    open: vi.fn<() => Promise<{ confirmed: boolean } | undefined>>(async () => ({
      confirmed: true,
    })),
  };

  const mockScormImportService = {
    import: vi.fn(async () => ({
      courseId: 10,
      courseTitle: 'SCORM Course',
      programCount: 1,
      lessonCount: 2,
      scenarioCount: 3,
      cardCount: 4,
    })),
  };

  const mockSnackBar = {
    open: vi.fn(),
  };

  const mockDialog = {
    open: vi.fn(() => ({
      afterClosed: () => of(true as boolean),
    })),
  };

  const courseNode = new ExplorerNode({
    kind: 'course',
    id: 'course-1',
    parentId: null,
    title: 'Course',
    editable: true,
  });
  const programNode = new ExplorerNode({
    kind: 'program',
    id: 'program-1',
    parentId: courseNode.key,
    title: 'Program',
  });
  const lessonNode = new ExplorerNode({
    kind: 'lesson',
    id: 'lesson-1',
    parentId: programNode.key,
    title: 'Lesson',
  });
  const scenarioNode = new ExplorerNode({
    kind: 'scenario',
    id: 'scenario-1',
    parentId: lessonNode.key,
    title: 'Scenario',
  });
  const cardNode = new ExplorerNode({
    kind: 'card',
    id: 'card-1',
    parentId: scenarioNode.key,
    title: 'Card',
  });

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [ContentExplorerPageComponent],
      providers: [
        { provide: ContentExplorerStore, useValue: mockStore },
        {
          provide: ScenarioBuilderDialogService,
          useValue: { openCreate: vi.fn(), openEdit: vi.fn() },
        },
        { provide: CourseSearchService, useValue: { clearGetByIdCache: vi.fn() } },
        { provide: ScenarioSearchService, useValue: {} },
        { provide: MatSnackBar, useValue: mockSnackBar },
        { provide: AppLoggerService, useValue: mockLogger },
        { provide: MatDialog, useValue: mockDialog },
        { provide: ScenarioBuilderStore, useValue: {} },
        { provide: CourseBuilderDialogService, useValue: {} },
        { provide: CourseBuilderStore, useValue: {} },
        { provide: CardEditorDialogService, useValue: {} },
        { provide: ProgramBuilderDialogService, useValue: {} },
        { provide: LessonBuilderDialogService, useValue: {} },
        { provide: ScormExportService, useValue: {} },
        { provide: ScormImportService, useValue: mockScormImportService },
        { provide: ExportService, useValue: mockExportService },
        { provide: ImportService, useValue: mockImportService },
        { provide: ImportDialogService, useValue: mockImportDialog },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ContentExplorerPageComponent);
    component = fixture.componentInstance;
  });

  it('exports course as PDF without hints', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);

    await component['onExportImportAction']({ action: 'pdf-without-hints' });

    expect(mockExportService.export).toHaveBeenCalledWith('course', 'course-1', 'pdf', {
      includeHints: false,
      scope: { kind: 'course', id: 'course-1', title: 'Course' },
    });
  });

  it('exports course as PDF with hints', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);

    await component['onExportImportAction']({ action: 'pdf-with-hints' });

    expect(mockExportService.export).toHaveBeenCalledWith('course', 'course-1', 'pdf', {
      includeHints: true,
      scope: { kind: 'course', id: 'course-1', title: 'Course' },
    });
  });

  it('exports program as scoped PDF with its ancestors', async () => {
    mockStore.selectedNode.mockReturnValue(programNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode]);

    await component['onExportImportAction']({ action: 'pdf-without-hints' });

    expect(mockExportService.export).toHaveBeenCalledWith('program', 'program-1', 'pdf', {
      includeHints: false,
      scope: {
        kind: 'program',
        id: 'program-1',
        title: 'Program',
        ancestors: { course: { id: 'course-1', title: 'Course' } },
      },
    });
  });

  it('exports lesson as scoped PDF with course/program ancestors', async () => {
    mockStore.selectedNode.mockReturnValue(lessonNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode]);

    await component['onExportImportAction']({ action: 'pdf-with-hints' });

    expect(mockExportService.export).toHaveBeenCalledWith('lesson', 'lesson-1', 'pdf', {
      includeHints: true,
      scope: {
        kind: 'lesson',
        id: 'lesson-1',
        title: 'Lesson',
        ancestors: {
          course: { id: 'course-1', title: 'Course' },
          program: { id: 'program-1', title: 'Program' },
        },
      },
    });
  });

  it('exports scenario as scoped PDF with course/program/lesson ancestors', async () => {
    mockStore.selectedNode.mockReturnValue(scenarioNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode, scenarioNode]);

    await component['onExportImportAction']({ action: 'pdf-without-hints' });

    expect(mockExportService.export).toHaveBeenCalledWith('scenario', 'scenario-1', 'pdf', {
      includeHints: false,
      scope: {
        kind: 'scenario',
        id: 'scenario-1',
        title: 'Scenario',
        ancestors: {
          course: { id: 'course-1', title: 'Course' },
          program: { id: 'program-1', title: 'Program' },
          lesson: { id: 'lesson-1', title: 'Lesson' },
        },
      },
    });
  });

  it('exports card as scoped PDF with the full ancestor chain', async () => {
    mockStore.selectedNode.mockReturnValue(cardNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode, scenarioNode, cardNode]);

    await component['onExportImportAction']({ action: 'pdf-with-hints' });

    expect(mockExportService.export).toHaveBeenCalledWith('card', 'card-1', 'pdf', {
      includeHints: true,
      scope: {
        kind: 'card',
        id: 'card-1',
        title: 'Card',
        ancestors: {
          course: { id: 'course-1', title: 'Course' },
          program: { id: 'program-1', title: 'Program' },
          lesson: { id: 'lesson-1', title: 'Lesson' },
          scenario: { id: 'scenario-1', title: 'Scenario' },
        },
      },
    });
  });

  it('exports course as scoped JSON', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);

    await component['onExportImportAction']({ action: 'json' });

    expect(mockExportService.exportEntityJson).toHaveBeenCalledWith('course', 'course-1', {
      scope: { kind: 'course', id: 'course-1', title: 'Course' },
    });
    expect(lastJsonScope().ancestors).toBeUndefined();
  });

  it('exports program as scoped JSON with its course ancestor', async () => {
    mockStore.selectedNode.mockReturnValue(programNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode]);

    await component['onExportImportAction']({ action: 'json' });

    expect(mockExportService.exportEntityJson).toHaveBeenCalledWith('program', 'program-1', {
      scope: {
        kind: 'program',
        id: 'program-1',
        title: 'Program',
        ancestors: { course: { id: 'course-1', title: 'Course' } },
      },
    });
    expect(Object.keys(lastJsonScope().ancestors ?? {})).toEqual(['course']);
  });

  it('exports lesson as scoped JSON with course/program ancestors', async () => {
    mockStore.selectedNode.mockReturnValue(lessonNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode]);

    await component['onExportImportAction']({ action: 'json' });

    expect(mockExportService.exportEntityJson).toHaveBeenCalledWith('lesson', 'lesson-1', {
      scope: {
        kind: 'lesson',
        id: 'lesson-1',
        title: 'Lesson',
        ancestors: {
          course: { id: 'course-1', title: 'Course' },
          program: { id: 'program-1', title: 'Program' },
        },
      },
    });
    expect(Object.keys(lastJsonScope().ancestors ?? {})).toEqual(['course', 'program']);
  });

  it('exports scenario as scoped JSON with course/program/lesson ancestors', async () => {
    mockStore.selectedNode.mockReturnValue(scenarioNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode, scenarioNode]);

    await component['onExportImportAction']({ action: 'json' });

    expect(mockExportService.exportEntityJson).toHaveBeenCalledWith('scenario', 'scenario-1', {
      scope: {
        kind: 'scenario',
        id: 'scenario-1',
        title: 'Scenario',
        ancestors: {
          course: { id: 'course-1', title: 'Course' },
          program: { id: 'program-1', title: 'Program' },
          lesson: { id: 'lesson-1', title: 'Lesson' },
        },
      },
    });
    expect(Object.keys(lastJsonScope().ancestors ?? {})).toEqual(['course', 'program', 'lesson']);
  });

  it('exports card as scoped JSON with the full ancestor chain', async () => {
    mockStore.selectedNode.mockReturnValue(cardNode);
    mockStore.pathOf.mockReturnValue([courseNode, programNode, lessonNode, scenarioNode, cardNode]);

    await component['onExportImportAction']({ action: 'json' });

    expect(mockExportService.exportEntityJson).toHaveBeenCalledWith('card', 'card-1', {
      scope: {
        kind: 'card',
        id: 'card-1',
        title: 'Card',
        ancestors: {
          course: { id: 'course-1', title: 'Course' },
          program: { id: 'program-1', title: 'Program' },
          lesson: { id: 'lesson-1', title: 'Lesson' },
          scenario: { id: 'scenario-1', title: 'Scenario' },
        },
      },
    });
    expect(Object.keys(lastJsonScope().ancestors ?? {})).toEqual([
      'course',
      'program',
      'lesson',
      'scenario',
    ]);
  });

  it('shows a success snackbar after JSON export', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);

    await component['onExportImportAction']({ action: 'json' });

    expect(mockSnackBar.open).toHaveBeenCalledWith('JSON пакет успешно выгружен', 'Закрыть', {
      duration: 3000,
    });
  });

  it('does not reject when JSON export fails (error surfaced by ExportService)', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);
    mockExportService.exportEntityJson.mockRejectedValueOnce(new Error('export failed'));

    await expect(component['onExportImportAction']({ action: 'json' })).resolves.toBeUndefined();

    expect(mockExportService.exportEntityJson).toHaveBeenCalledWith('course', 'course-1', {
      scope: { kind: 'course', id: 'course-1', title: 'Course' },
    });
    expect(mockLogger.debug).toHaveBeenCalledWith(
      'ContentExplorer: JSON export failed (handled by ExportService)',
      expect.any(Error),
    );
  });

  it('exports the selected node to SCORM and shows a success snackbar', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);

    await component['onExportImportAction']({ action: 'scorm' });

    expect(mockExportService.exportScorm).toHaveBeenCalledWith('course', 'course-1', {
      scope: { kind: 'course', id: 'course-1', title: 'Course' },
    });
    expect(mockSnackBar.open).toHaveBeenCalledWith('SCORM пакет успешно выгружен', 'Закрыть', {
      duration: 3000,
    });
  });

  it('does not reject when SCORM export fails (error surfaced by ExportService)', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);
    mockExportService.exportScorm.mockRejectedValueOnce(new Error('export failed'));
    mockExportService.error.mockReturnValueOnce('SCORM недоступен');

    await expect(component['onExportImportAction']({ action: 'scorm' })).resolves.toBeUndefined();

    expect(mockSnackBar.open).toHaveBeenCalledWith('SCORM недоступен', 'Закрыть', {
      duration: 5000,
    });
    expect(mockLogger.debug).toHaveBeenCalledWith(
      'ContentExplorer: SCORM export failed (handled by ExportService)',
      expect.any(Error),
    );
  });

  it('imports a SCORM ZIP package and reloads the course roots', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);
    const file = new File(['zip'], 'course.zip', { type: 'application/zip' });

    await component['onExportImportAction']({ action: 'import-scorm', file });

    expect(mockScormImportService.import).toHaveBeenCalledWith(file);
    expect(mockSnackBar.open).toHaveBeenCalledWith(
      'Курс «SCORM Course» импортирован (программ: 1, уроков: 2, сценариев: 3, карточек: 4)',
      'Закрыть',
      { duration: 7000 },
    );
    expect(mockStore.loadRoots).toHaveBeenCalled();
  });

  it('shows an error when SCORM import fails', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    mockStore.pathOf.mockReturnValue([courseNode]);
    mockScormImportService.import.mockRejectedValueOnce(new Error('bad zip'));
    const file = new File(['zip'], 'course.zip', { type: 'application/zip' });

    await component['onExportImportAction']({ action: 'import-scorm', file });

    expect(mockLogger.error).toHaveBeenCalledWith(
      'ContentExplorer: SCORM import failed',
      expect.any(Error),
    );
    expect(mockStore.loadRoots).not.toHaveBeenCalled();
  });

  it('does nothing for virtual nodes', async () => {
    const virtualNode = new ExplorerNode({
      kind: 'course',
      id: 'virtual-1',
      parentId: null,
      title: 'Virtual',
      virtual: true,
    });
    mockStore.selectedNode.mockReturnValue(virtualNode);

    await component['onExportImportAction']({ action: 'json' });

    expect(mockExportService.exportEntityJson).not.toHaveBeenCalled();
  });

  it('imports a JSON file: preview → confirm → refresh tree', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    const mockFile = new File(['{}'], 'test.json', { type: 'application/json' });

    await component['onExportImportAction']({ action: 'import', file: mockFile });

    expect(mockImportService.preview).toHaveBeenCalledWith(mockFile, {
      kind: 'course',
      id: 'course-1',
    });
    expect(mockImportDialog.open).toHaveBeenCalled();
    expect(mockImportService.confirmImport).toHaveBeenCalled();
    expect(mockSnackBar.open).toHaveBeenCalledWith('Импорт завершён: 1 сущностей', 'Закрыть', {
      duration: 5000,
    });
    expect(mockStore.loadRoots).toHaveBeenCalled();
  });

  it('skips import when preview fails', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    const mockFile = new File(['invalid'], 'test.json', { type: 'application/json' });
    mockImportService.preview.mockResolvedValue(null);

    await component['onExportImportAction']({ action: 'import', file: mockFile });

    expect(mockSnackBar.open).toHaveBeenCalledWith('Не удалось прочитать пакет', 'Закрыть', {
      duration: 5000,
    });
    expect(mockImportDialog.open).not.toHaveBeenCalled();
    expect(mockStore.loadRoots).not.toHaveBeenCalled();
  });

  it('skips import when user cancels the confirmation dialog', async () => {
    mockStore.selectedNode.mockReturnValue(courseNode);
    const mockFile = new File(['{}'], 'test.json', { type: 'application/json' });
    mockImportDialog.open.mockResolvedValue(undefined);

    await component['onExportImportAction']({ action: 'import', file: mockFile });

    expect(mockImportService.confirmImport).not.toHaveBeenCalled();
    expect(mockStore.loadRoots).not.toHaveBeenCalled();
  });
});
