/**
 * Страница единого проводника контента (`/tools/content`).
 *
 * Объединяет всю иерархию `Course → Program → Lesson → Scenario → Card`:
 * слева — дерево с ленивой загрузкой, справа — детали выбранного узла.
 *
 * Диалоговая оркестрация живёт здесь (а не в фиче), потому что FSD
 * запрещает cross-feature импорты между feature-слайсами: страница
 * открывает существующие билдеры (course/scenario/card) и обновляет
 * дерево после сохранения.
 *
 * Deep links: `/tools/content?courseId&programId&lessonId&scenarioId&cardId`
 * — авто-раскрытие цепочки и выбор узла (см. ExplorerRevealTarget).
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  DestroyRef,
  NgZone,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';
import type { MatButtonToggleChange } from '@angular/material/button-toggle';
import type { PageEvent } from '@angular/material/paginator';

import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { CourseSearchService } from '../../../entities/course/search/course-search.service';
import {
  appendScenarioToLessonPayload,
  courseWithProgramsToWritePayload,
  removeScenarioFromLessonPayload,
} from '../../../entities/course/utils/course-write-payload.utils';
import { ContentExplorerStore } from '../../../features/content-explorer/services/content-explorer.store';
import type {
  ExplorerNode,
  ExplorerPlacement,
} from '../../../features/content-explorer/services/content-explorer.store';
import { ExplorerDetailComponent } from '../../../features/content-explorer/components/explorer-detail/explorer-detail.component';
import { ExplorerTreeComponent } from '../../../features/content-explorer/components/explorer-tree/explorer-tree.component';
import { CourseBuilderDialogService } from '../../../features/course-builder/components/course-builder-dialog/course-builder-dialog.service';
import { CourseBuilderStore } from '../../../features/course-builder/services/course-builder.store';
import { ProgramBuilderDialogService } from '../../../features/program-builder/components/program-builder-dialog/program-builder-dialog.service';
import { LessonBuilderDialogService } from '../../../features/lesson-builder/components/lesson-builder-dialog/lesson-builder-dialog.service';
import { ScenarioBuilderDialogService } from '../../../features/scenario-builder/components/scenario-builder-dialog/scenario-builder-dialog.service';
import { ScenarioBuilderStore } from '../../../features/scenario-builder/services/scenario-builder.store';
import type { ScenarioListScope } from '../../../entities/scenario/model';
import { UiPaginationComponent } from '../../../shared/utils/pagination';
import { CardEditorDialogService } from '../../../features/card-editor/components/card-editor-dialog/card-editor-dialog.service';
import type { CardEditorCreateContext } from '../../../features/card-editor/components/card-editor-dialog/card-editor-dialog.types';
import { ScenarioSearchService } from '../../../entities/scenario/search/scenario-search.service';
import type { Scenario, ScenarioIndexEntry } from '../../../entities/scenario/model';
import { CardEditorStore } from '../../../features/card-editor/services/card-editor.store';
import { ProgramsApiService } from '../../../entities/program/api/programs-api.service';
import { LessonsApiService } from '../../../entities/lesson/api/lessons-api.service';
import { EXPLORER_CARD_KIND_OPTIONS } from '../../../features/content-explorer/types/content-explorer.types';

const TREE_WIDTH_KEY = 'content_explorer_tree_width';
const TREE_MIN_WIDTH = 280;
const TREE_MAX_WIDTH = 900;
const TREE_DEFAULT_WIDTH = 360;

import { CourseDeleteConfirmDialogComponent } from './course-delete-confirm-dialog.component';
import { ScenarioDeleteConfirmDialogComponent } from './scenario-delete-confirm-dialog.component';
import { ProgramDeleteConfirmDialogComponent } from './program-delete-confirm-dialog.component';
import { LessonDeleteConfirmDialogComponent } from './lesson-delete-confirm-dialog.component';
import { CardDeleteConfirmDialogComponent } from './card-delete-confirm-dialog.component';
import {
  readUserContentOverlay,
  writeUserContentOverlay,
} from '../../../entities/user/overlay/user-content-overlay.storage';
import {
  ExportCancelledError,
  ExportService,
} from '../../../shared/export/services/export.service';
import { ScormImportService } from '../../../entities/course/api/scorm-import.service';
import { getApiErrorMessage } from '../../../shared/api/api-error.utils';
import { ImportDialogService } from '../../../shared/export/ui/import-dialog/import-dialog.service';
import { ImportService } from '../../../shared/export/services/import.service';
import type { ExportImportRequestedEvent } from '../../../shared/export/ui/export-import-panel';
import type { ExportScope, ImportPreview, ImportTarget } from '../../../shared/export/types';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-content-explorer-page',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatIconModule,
    MatListModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    UiPaginationComponent,
    ExplorerTreeComponent,
    ExplorerDetailComponent,
  ],
  templateUrl: './content-explorer-page.component.html',
  styleUrl: './content-explorer-page.component.scss',
})
export class ContentExplorerPageComponent implements OnInit {
  /** Хранилище дерева проводника */
  protected readonly store = inject(ContentExplorerStore);
  private readonly route = inject(ActivatedRoute);
  private readonly courseBuilderDialog = inject(CourseBuilderDialogService);
  /** Экспорт/удаление курсов — переиспользует store конструктора курсов. */
  private readonly courseBuilderStore = inject(CourseBuilderStore);
  private readonly scenarioBuilderDialog = inject(ScenarioBuilderDialogService);
  /**
   * Store конструктора сценариев — переиспользуется Проводником для удаления
   * сценария и «Каталога сценариев» (список, scope, пагинация). Состояние
   * списка НЕ дублируется в store Проводника (план, Этап 4).
   */
  protected readonly scenarioBuilderStore = inject(ScenarioBuilderStore);
  private readonly cardEditorDialog = inject(CardEditorDialogService);
  /** Store for card editor operations (delete, create). */
  private readonly cardEditorStore = inject(CardEditorStore);
  private readonly programBuilderDialog = inject(ProgramBuilderDialogService);
  private readonly lessonBuilderDialog = inject(LessonBuilderDialogService);
  private readonly programsApi = inject(ProgramsApiService);
  private readonly lessonsApi = inject(LessonsApiService);
  private readonly scenarioSearchService = inject(ScenarioSearchService);
  private readonly courseSearchService = inject(CourseSearchService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly logger = inject(AppLoggerService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);
  private readonly exportService = inject(ExportService);
  private readonly scormImportService = inject(ScormImportService);
  private readonly importDialog = inject(ImportDialogService);
  private readonly importService = inject(ImportService);

  /** Whether a dialog flow is in progress (passed to the detail panel). */
  protected readonly acting = signal(false);

  // ── Tree resize logic ──────────────────────────────────────────

  readonly treeWidth = signal<number>(
    isPlatformBrowser(this.platformId)
      ? Number(localStorage.getItem(TREE_WIDTH_KEY)) || TREE_DEFAULT_WIDTH
      : TREE_DEFAULT_WIDTH,
  );

  readonly isResizing = signal(false);

  private _isResizing = false;
  private _startX = 0;
  private _startWidth = 0;

  readonly onMouseDownResize = (event: MouseEvent) => {
    event.preventDefault();
    this._isResizing = true;
    this.isResizing.set(true);
    this._startX = event.clientX;
    this._startWidth = this.treeWidth();

    // Listen outside Angular zone to avoid excessive change detection
    this.ngZone.runOutsideAngular(() => {
      const onMouseMove = (e: MouseEvent) => this._onMouseMove(e);
      const onMouseUp = () => {
        this._isResizing = false;
        this.isResizing.set(false);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  };

  private _onMouseMove = (event: MouseEvent) => {
    if (!this._isResizing) return;
    const delta = event.clientX - this._startX;
    const newWidth = Math.min(TREE_MAX_WIDTH, Math.max(TREE_MIN_WIDTH, this._startWidth + delta));
    this.treeWidth.set(newWidth);
  };

  constructor() {
    // Persist tree width to localStorage
    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(TREE_WIDTH_KEY, String(this.treeWidth()));
      }
    });

    // Cleanup: stop resizing on destroy
    this.destroyRef.onDestroy(() => {
      this._isResizing = false;
    });
  }
  /** Открыт ли inline-каталог сценариев в header-зоне страницы. */
  protected readonly catalogOpen = signal(false);
  /** Backlinks «Где используется» for the selected card. */
  protected readonly cardUsages = signal<readonly ScenarioIndexEntry[] | null>(null);
  protected readonly cardUsagesLoading = signal(false);
  /** Card kind derived from selected node (for create-card action). */
  protected readonly cardKind = computed(() => {
    const node = this.store.selectedNode();
    if (node?.kind === 'card') {
      const data = node.data as { kind?: string } | undefined;
      return data?.kind ?? '';
    }
    return '';
  });

  /** Card kinds offered when creating a card (shared with the detail panel). */
  protected readonly cardKinds = computed(() => EXPLORER_CARD_KIND_OPTIONS);

  async ngOnInit(): Promise<void> {
    await this.store.loadRoots();
    void this.revealFromQuery();
  }

  /** «Редактировать» — открывает соответствующий билдер для выбранного узла. */
  protected async onEditRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.virtual || this.acting()) {
      return;
    }

    this.acting.set(true);
    try {
      switch (node.kind) {
        case 'course': {
          // forceEdit — курс всегда открывается в режиме редактирования
          // (frontend read-only fallback отключён; права проверяет бэкенд).
          const result = await this.courseBuilderDialog.openEdit(node.id, { forceEdit: true });
          if (result?.imported) {
            // SCORM-импорт создал новый курс — перечитываем корни каталога.
            this.courseSearchService.clearGetByIdCache();
            await this.store.loadRoots();
          } else if (result?.saved) {
            await this.store.refreshNode(node);
          }
          break;
        }
        case 'program': {
          const result = await this.programBuilderDialog.openEdit(node.id);
          if (result?.saved) {
            await this.applyPlacementAfterSave(
              node,
              result.courseId ? { courseId: result.courseId } : undefined,
            );
          }
          break;
        }
        case 'lesson': {
          const result = await this.lessonBuilderDialog.openEdit(node.id);
          if (result?.saved) {
            await this.applyPlacementAfterSave(
              node,
              result.programId
                ? { courseId: result.courseId, programId: result.programId }
                : undefined,
            );
          }
          break;
        }
        case 'scenario': {
          const result = await this.scenarioBuilderDialog.openEdit(node.id);
          if (result?.saved) {
            await this.applyPlacementAfterSave(node, result.placement);
          }
          break;
        }
        case 'card': {
          const parentScenario = node.parentId ? this.store.getByKey(node.parentId) : null;
          const result = await this.cardEditorDialog.openEdit(node.id);
          if (!result?.saved) {
            break;
          }

          if (result.scenarioId) {
            await this.applyPlacementAfterSave(node, {
              courseId: result.courseId,
              programId: result.programId,
              lessonId: result.lessonId,
              scenarioId: result.scenarioId,
            });
            break;
          }

          if (parentScenario && parentScenario.kind === 'scenario') {
            await this.store.refreshNode(parentScenario);
          }
          break;
        }
      }
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Applies the placement saved in an authoring dialog to the explorer tree.
   *
   * @remarks
   * `refreshNode()` keeps the node in its old parent, so an actual placement
   * change must go through `relocateNode()`. When the store implementation is
   * not available (isolated unit tests), the method falls back to a plain
   * refresh. An active search overlay is cleared first: it renders a filtered
   * snapshot and would otherwise hide the moved node.
   */
  private async applyPlacementAfterSave(
    node: ExplorerNode,
    placement?: ExplorerPlacement,
  ): Promise<void> {
    if (this.store.searchVisibleKeys?.()) {
      this.store.clearSearch();
    }

    if (!placement || typeof this.store.relocateNode !== 'function') {
      await this.store.refreshNode(node);
      return;
    }

    const relocated = await this.store.relocateNode(node, placement);
    if (!relocated) {
      await this.store.refreshNode(node);
      this.snackBar.open('Не удалось отобразить перемещённый узел в дереве', 'Закрыть', {
        duration: 6000,
      });
    }
  }

  /**
   * «+ Программа» — открывает конструктор программ в режиме создания
   * с привязкой к выбранному курсу. После сохранения обновляет узел курса,
   * чтобы новая программа появилась в дереве.
   */
  protected async onAddProgramRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'course' || this.acting()) {
      return;
    }

    this.acting.set(true);
    try {
      const result = await this.programBuilderDialog.openCreate(node.id);
      if (result?.saved) {
        // Expand the parent so the newly created program is visible immediately.
        node.expanded.set(true);
        await this.store.refreshNode(node);
      }
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * «+ Урок» — открывает конструктор уроков в режиме создания
   * с привязкой к выбранному треку. После сохранения обновляет узел трека,
   * чтобы новый урок появился в дереве.
   */
  protected async onAddLessonRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'program' || this.acting()) {
      return;
    }

    this.acting.set(true);
    try {
      const result = await this.lessonBuilderDialog.openCreate(node.id);
      if (result?.saved) {
        // Expand the parent so the newly created lesson is visible immediately.
        node.expanded.set(true);
        await this.store.refreshNode(node);
      }
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * «+ Сценарий» — открывает конструктор сценариев в режиме создания.
   *
   * После сохранения привязывает созданный сценарий к выбранному уроку
   * (точечный PUT курса целиком через `CourseWritePayload`), обновляет узел
   * урока в дереве и выбирает новый scenario-узел.
   *
   * Ошибка привязки некритична: сценарий уже создан — показывается
   * неблокирующее уведомление, откат не выполняется.
   */
  protected async onAddScenarioRequested(): Promise<void> {
    if (this.acting()) {
      return;
    }

    const lessonNode = this.store.selectedNode();
    const path = lessonNode ? this.store.pathOf(lessonNode) : [];
    const courseNode = path.find((n) => n.kind === 'course');
    const programNode = path.find((n) => n.kind === 'program');

    const hasLessonContext =
      lessonNode !== null &&
      lessonNode.kind === 'lesson' &&
      !lessonNode.virtual &&
      lessonNode.editable;

    const courseEntry = courseNode?.data as
      { knownLanguage?: string; learningLanguage?: string; languagePairId?: number } | undefined;
    const context = {
      lessonId: lessonNode?.kind === 'lesson' ? lessonNode.id : undefined,
      courseId: courseNode?.id,
      programId: programNode?.id,
      languagePairId: courseEntry?.languagePairId,
    };

    this.acting.set(true);
    try {
      const result = await this.scenarioBuilderDialog.openCreate(context);

      if (!result?.saved || !result.scenarioId) {
        if (result) {
          this.snackBar.open('Создание сценария отменено', undefined, { duration: 5000 });
        }
        return;
      }

      if (!hasLessonContext || !lessonNode) {
        this.snackBar.open('Сценарий создан', undefined, { duration: 5000 });
        return;
      }

      const bound = await this.bindScenarioToLesson(lessonNode, result.scenarioId);

      if (!bound) {
        this.snackBar.open(
          'Сценарий создан, но не удалось привязать его к уроку — добавьте его в конструкторе курсов',
          'Закрыть',
          { duration: 8000 },
        );
        return;
      }

      // Дерево показывает сценарии урока по `lesson.scenarioIds`: раскрываем
      // узел урока (иначе refreshNode не перезагрузит детей) и выбираем
      // новый scenario-узел.
      lessonNode.expanded.set(true);
      await this.store.refreshNode(lessonNode);
      this.selectScenarioNode(lessonNode, result.scenarioId);
      this.snackBar.open('Сценарий создан и добавлен в урок', undefined, { duration: 5000 });
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Привязывает сценарий к уроку точечным обновлением курса (`PUT /courses/{id}`):
   * свежий `getById` → маппинг в `CourseWritePayload` без валидаций
   * `normalizeDraft` → append `scenarioId` в целевой урок → `update` →
   * сброс кеша `getById`.
   *
   * @returns `true` при успешном PUT; `false` при ошибке (сценарий сохранён).
   */
  private async bindScenarioToLesson(
    lessonNode: ExplorerNode,
    scenarioId: string,
  ): Promise<boolean> {
    const courseNode = this.store.pathOf(lessonNode).find((node) => node.kind === 'course');
    if (!courseNode) {
      return false;
    }

    try {
      const course = await this.courseSearchService.getById(courseNode.id);
      const payload = appendScenarioToLessonPayload(
        courseWithProgramsToWritePayload(course),
        lessonNode.id,
        scenarioId,
      );
      await this.courseSearchService.update(courseNode.id, payload);
      this.courseSearchService.clearGetByIdCache();
      return true;
    } catch (error) {
      this.logger.error('ContentExplorer: failed to bind scenario to lesson', error);
      return false;
    }
  }

  /** Выбирает scenario-узел урока в дереве (после refreshNode дети пересоздаются). */
  private selectScenarioNode(lessonNode: ExplorerNode, scenarioId: string): void {
    const children = lessonNode.children();
    const scenarioNode = children?.find(
      (node) => node.kind === 'scenario' && node.id === scenarioId,
    );
    if (scenarioNode) {
      this.store.selectNode(scenarioNode);
    }
  }

  // ——— «Каталог сценариев» (Этап 4 миграции) ———

  /**
   * Переключает видимость inline-каталога сценариев. При открытии список
   * перезагружается: `ScenarioBuilderStore` — root-синглтон, его список
   * может быть устаревшим с прошлого открытия.
   */
  protected onToggleCatalog(): void {
    this.catalogOpen.update((open) => !open);
    if (this.catalogOpen()) {
      void this.scenarioBuilderStore.loadList();
    }
  }

  /** Безопасный доступ к элементам текущей страницы списка каталога. */
  protected catalogItems(): readonly ScenarioIndexEntry[] {
    return this.scenarioBuilderStore.indexItems() ?? [];
  }

  /**
   * Смена scope каталога («Мои / Опубликованные / Все»). `setListScope`
   * сбрасывает пагинацию на страницу 0; список перезагружается здесь
   * (store сам этого не делает — как и на старой странице конструктора).
   */
  protected onCatalogScopeChange(event: MatButtonToggleChange): void {
    this.scenarioBuilderStore.setListScope(event.value as ScenarioListScope);
    void this.scenarioBuilderStore.loadList();
  }

  /**
   * Пагинация каталога. Дерево при этом не трогается: сценарии урока
   * грузятся по `lesson.scenarioIds` без пагинации (осознанное
   * ограничение, план Этап 4).
   */
  protected onCatalogPageChange(event: PageEvent): void {
    this.scenarioBuilderStore.setPage(event.pageIndex, event.pageSize);
    void this.scenarioBuilderStore.loadList();
  }

  /**
   * «Создать сценарий» из каталога — создание без привязки к уроку
   * (даже если в дереве выбран lesson-узел). После сохранения достаточно
   * перезагрузить список каталога: автономные сценарии в дереве не живут.
   */
  protected async onCatalogCreateRequested(): Promise<void> {
    if (this.acting()) {
      return;
    }

    this.acting.set(true);
    try {
      const result = await this.scenarioBuilderDialog.openCreate();
      if (result?.saved) {
        await this.scenarioBuilderStore.loadList();
        this.snackBar.open('Сценарий создан', undefined, { duration: 5000 });
      }
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * «Редактировать» из каталога — открывает общий диалог сценария
   * (для чужих сценариев он read-only). Дерево не меняется; после
   * сохранения перезагружается список каталога.
   */
  protected async onCatalogEditRequested(scenarioId: string): Promise<void> {
    if (this.acting()) {
      return;
    }

    this.acting.set(true);
    try {
      const result = await this.scenarioBuilderDialog.openEdit(scenarioId);
      if (result?.saved) {
        await this.scenarioBuilderStore.loadList();
      }
    } finally {
      this.acting.set(false);
    }
  }

  /** «Создать курс» — открывает конструктор курсов в режиме создания. */
  protected async onCreateCourseRequested(): Promise<void> {
    if (this.acting()) {
      return;
    }
    this.acting.set(true);
    try {
      const result = await this.courseBuilderDialog.openCreate();
      if (result?.saved) {
        await this.store.loadRoots();
      }
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Удаление выбранного сценария (с подтверждением).
   *
   * После подтверждения делегирует удаление в `ScenarioBuilderStore`
   * (с проверкой владения по данным узла), затем каскадно убирает id
   * сценария из `lesson.scenarioIds` урока (защитная мера на случай,
   * если бэкенд не делает это сам), обновляет узел урока в дереве и
   * снимает выделение. Ошибка удаления — snackbar с текстом из store.
   */
  protected async onDeleteScenarioRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'scenario' || node.virtual || !node.editable || this.acting()) {
      return;
    }

    const confirmed = await this.dialog
      .open(ScenarioDeleteConfirmDialogComponent, {
        minWidth: '400px',
        data: { scenarioTitle: node.title() },
      })
      .afterClosed()
      .toPromise();

    if (!confirmed) {
      return;
    }

    this.acting.set(true);
    try {
      const entry = this.scenarioEntryFromNode(node);
      await this.scenarioBuilderStore.deleteScenario(node.id, entry);
      const error = this.scenarioBuilderStore.error();
      if (error) {
        this.snackBar.open(error, 'Закрыть', { duration: 8000 });
        return;
      }

      const lessonNode = node.parentId ? this.store.getByKey(node.parentId) : null;
      if (lessonNode && lessonNode.kind === 'lesson') {
        // Защитный каскад: убираем id из lesson.scenarioIds (идемпотентно —
        // если бэкенд уже убрал, payload не меняется и PUT не нужен).
        await this.unbindScenarioFromLesson(lessonNode, node.id);
        await this.store.refreshNode(lessonNode);
      }
      this.persistDeletedId('scenarios', node.id);
      if (this.store.searchVisibleKeys()) {
        this.store.clearSearch();
      }
      this.store.clearSelection();
      this.snackBar.open('Сценарий удалён', 'Закрыть', { duration: 4000 });
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Удаление выбранной программы (с подтверждением).
   *
   * Каскадно удаляет все вложенные данные (уроки, сценарии, карточки)
   * через API. Обновляет родительский узел курса и снимает выделение.
   */
  protected async onDeleteProgramRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'program' || this.acting()) {
      return;
    }

    const confirmed = await this.dialog
      .open(ProgramDeleteConfirmDialogComponent, {
        minWidth: '400px',
        data: { programTitle: node.title() },
      })
      .afterClosed()
      .toPromise();

    if (!confirmed) {
      return;
    }

    this.acting.set(true);
    try {
      await this.programsApi.delete(node.id);
      this.persistDeletedId('programs', node.id);
      // Обновляем родительский курс (чтобы пересчитать количество уроков)
      const courseNode = this.store.parentCourseOf(node);
      if (courseNode) {
        await this.store.refreshNode(courseNode);
      }
      this.store.clearSelection();
      this.snackBar.open('Программа удалена', 'Закрыть', { duration: 4000 });
    } catch (error) {
      this.logger.error('ContentExplorer: failed to delete program', error);
      this.snackBar.open('Не удалось удалить программу', 'Закрыть', { duration: 8000 });
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Удаление выбранного урока (с подтверждением).
   *
   * Каскадно удаляет все вложенные данные (сценарии, карточки)
   * через API. Обновляет родительский трек и снимает выделение.
   */
  protected async onDeleteLessonRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'lesson' || this.acting()) {
      return;
    }

    const confirmed = await this.dialog
      .open(LessonDeleteConfirmDialogComponent, {
        minWidth: '400px',
        data: { lessonTitle: node.title() },
      })
      .afterClosed()
      .toPromise();

    if (!confirmed) {
      return;
    }

    this.acting.set(true);
    try {
      await this.lessonsApi.delete(node.id);
      this.persistDeletedId('lessons', node.id);
      // Обновляем родительский трек (чтобы пересчитать количество сценариев)
      const programNode = node.parentId ? this.store.getByKey(node.parentId) : null;
      if (programNode && programNode.kind === 'program') {
        await this.store.refreshNode(programNode);
      }
      this.store.clearSelection();
      this.snackBar.open('Урок удалён', 'Закрыть', { duration: 4000 });
    } catch (error) {
      this.logger.error('ContentExplorer: failed to delete lesson', error);
      this.snackBar.open('Не удалось удалить урок', 'Закрыть', { duration: 8000 });
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Создание карточки из проводника контента.
   *
   * Передаёт в диалог контекст выбранной иерархии (курс → программа → урок →
   * сценарий), чтобы новая карточка сразу попала в нужный сценарий. После
   * сохранения обновляет сценарий в дереве.
   *
   * @remarks
   * `kind` приходит либо из данных выбранной карточки («Создать карточку»),
   * либо из меню типов у выбранного сценария («Добавить карточку»). Диалог
   * редактора требует конкретный `CardKind`, поэтому пустой kind игнорируется.
   */
  protected async onCreateCardRequested(kind: string): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || this.acting() || !kind) {
      return;
    }

    const context = this.cardCreateContextForNode(node);

    this.acting.set(true);
    try {
      const result = await this.cardEditorDialog.openCreate(
        kind as import('../../../entities/card/model').CardKind,
        context,
      );
      if (result?.saved) {
        this.expandScenarioForNode(node);
        await this.refreshScenarioNode(result.scenarioId);
        this.snackBar.open('Карточка создана', 'Закрыть', { duration: 4000 });
      }
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Раскрывает сценарий, в который была добавлена карточка.
   *
   * @remarks
   * `ContentExplorerStore.refreshNode()` перезагружает детей только у
   * раскрытого узла, поэтому без этого новая карточка не появится в дереве
   * сразу после сохранения.
   */
  private expandScenarioForNode(node: ExplorerNode): void {
    const scenarioNode =
      node.kind === 'scenario' ? node : node.parentId ? this.store.getByKey(node.parentId) : null;
    if (scenarioNode?.kind === 'scenario') {
      scenarioNode.expanded.set(true);
    }
  }

  /**
   * Builds the card create context from the selected node path.
   *
   * @remarks
   * For a card node the scenario is its parent; for a scenario node it is the
   * node itself. Course/program/lesson IDs come from the same path.
   */
  private cardCreateContextForNode(node: ExplorerNode): CardEditorCreateContext {
    const path = this.store.pathOf(node);
    const scenarioNode =
      node.kind === 'scenario' ? node : path.find((item) => item.kind === 'scenario');
    const lessonNode = path.find((item) => item.kind === 'lesson');
    const programNode = path.find((item) => item.kind === 'program');
    const courseNode = path.find((item) => item.kind === 'course');
    const courseData = courseNode?.data as { languagePairId?: number } | undefined;

    const context: CardEditorCreateContext = {
      scenarioId: scenarioNode?.id,
      lessonId: lessonNode?.id,
      programId: programNode?.id,
      courseId: courseNode?.id,
    };
    if (courseData?.languagePairId !== undefined) {
      context.languagePairId = String(courseData.languagePairId);
    }
    return context;
  }

  /** Refreshes a loaded scenario node by ID, if it exists in the tree. */
  private async refreshScenarioNode(scenarioId: string | undefined): Promise<void> {
    if (!scenarioId) {
      return;
    }

    const scenarioNode = this.store.getByKey(`scenario:${scenarioId}`);
    if (scenarioNode) {
      await this.store.refreshNode(scenarioNode);
    }
  }

  /**
   * Удаление выбранной карточки (с подтверждением).
   *
   * Делегирует удаление в `CardEditorStore` (с проверкой: не используется
   * в сценариях, нет результатов обучения). Обновляет родительский
   * сценарий в дереве и снимает выделение.
   */
  protected async onDeleteCardRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'card' || this.acting()) {
      return;
    }

    const confirmed = await this.dialog
      .open(CardDeleteConfirmDialogComponent, {
        minWidth: '400px',
        data: { cardTitle: node.title() },
      })
      .afterClosed()
      .toPromise();

    if (!confirmed) {
      return;
    }

    this.acting.set(true);
    try {
      const success = await this.cardEditorStore.deleteCard(node.id);
      const error = this.cardEditorStore.error();
      if (!success && error) {
        this.snackBar.open(error, 'Закрыть', { duration: 8000 });
        return;
      }
      // Обновляем родительский сценарий
      const parentScenario = node.parentId ? this.store.getByKey(node.parentId) : null;
      if (parentScenario && parentScenario.kind === 'scenario') {
        await this.store.refreshNode(parentScenario);
      }
      this.persistDeletedId('cards', node.id);
      if (this.store.searchVisibleKeys()) {
        this.store.clearSearch();
      }
      this.store.clearSelection();
      this.snackBar.open('Карточка удалена', 'Закрыть', { duration: 4000 });
    } catch (error) {
      this.logger.error('ContentExplorer: failed to delete card', error);
      this.snackBar.open('Не удалось удалить карточку', 'Закрыть', { duration: 8000 });
    } finally {
      this.acting.set(false);
    }
  }

  /** Собирает `ScenarioIndexEntry` из данных scenario-узла (для проверки владения). */
  private scenarioEntryFromNode(node: ExplorerNode): ScenarioIndexEntry | undefined {
    const scenario = node.data as Scenario | null;
    if (!scenario) {
      return undefined;
    }
    return {
      id: scenario.id,
      title: scenario.title,
      authorId: scenario.authorId,
      cardSourceMode: scenario.cardSource.mode,
      cardSourceSummary: '',
      published: scenario.published,
      updatedAt: scenario.updatedAt,
    };
  }

  /**
   * Каскадно убирает сценарий из `scenarioIds` урока точечным обновлением курса
   * (`PUT /courses/{id}`): свежий `getById` → маппинг в `CourseWritePayload` →
   * удаление id → `update` → сброс кеша `getById`. Некритичная операция:
   * при ошибке дерево уже отрисует «Сценарий (не найден в каталоге)».
   */
  private async unbindScenarioFromLesson(
    lessonNode: ExplorerNode,
    scenarioId: string,
  ): Promise<void> {
    const courseNode = this.store.pathOf(lessonNode).find((node) => node.kind === 'course');
    if (!courseNode) {
      return;
    }

    try {
      const course = await this.courseSearchService.getById(courseNode.id);
      const lesson = course.programs
        .flatMap((program) => program.lessons ?? [])
        .find((item) => item.id === lessonNode.id);
      if (!lesson || !lesson.scenarioIds.includes(scenarioId)) {
        // Сценарий уже не привязан к уроку (каскад на бэкенде) — PUT не нужен.
        return;
      }

      const payload = removeScenarioFromLessonPayload(
        courseWithProgramsToWritePayload(course),
        lessonNode.id,
        scenarioId,
      );
      await this.courseSearchService.update(courseNode.id, payload);
      this.courseSearchService.clearGetByIdCache();
    } catch (error) {
      this.logger.error('ContentExplorer: failed to unbind scenario from lesson', error);
    }
  }

  /** Удаление выбранного курса (с подтверждением). */
  protected async onDeleteCourseRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'course' || this.acting()) {
      return;
    }

    const confirmed = await this.dialog
      .open(CourseDeleteConfirmDialogComponent, {
        minWidth: '400px',
        data: { courseTitle: node.title() },
      })
      .afterClosed()
      .toPromise();

    if (!confirmed) {
      return;
    }

    this.acting.set(true);
    try {
      await this.courseBuilderStore.deleteCourse(node.id);
      const error = this.courseBuilderStore.error();
      if (error) {
        this.snackBar.open(error, 'Закрыть', { duration: 8000 });
        return;
      }
      this.persistDeletedId('courses', node.id);
      this.store.clearSelection();
      if (this.store.searchVisibleKeys()) {
        this.store.clearSearch();
      }
      await this.store.loadRoots();
      this.snackBar.open('Курс удалён', 'Закрыть', { duration: 4000 });
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Persists a deleted entity ID to the user-content overlay so it survives page reloads.
   *
   * @param kind - Entity kind: 'courses', 'programs', 'lessons', 'scenarios', 'cards'.
   * @param id - The entity ID to mark as deleted.
   */
  private persistDeletedId(kind: string, id: string): void {
    const overlay = readUserContentOverlay();
    const key = kind as keyof NonNullable<typeof overlay.deletedSystemIds>;
    const existing = overlay.deletedSystemIds?.[key] ?? [];
    if (!existing.includes(id)) {
      overlay.deletedSystemIds = {
        ...overlay.deletedSystemIds,
        [key]: [...existing, id],
      };
      writeUserContentOverlay(overlay);
    }
  }

  /** «Где используется» — сценарии, ссылающие на выбранную карточку. */
  protected async onShowUsagesRequested(): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.kind !== 'card' || this.cardUsagesLoading()) {
      return;
    }

    this.cardUsagesLoading.set(true);
    try {
      const usages = await this.scenarioSearchService.findUsingCard(node.id);
      this.cardUsages.set(usages);
    } catch {
      this.cardUsages.set([]);
    } finally {
      this.cardUsagesLoading.set(false);
    }
  }

  /**
   * Обрабатывает deep-link query-параметры: раскрывает цепочку
   * `courseId → programId → lessonId → scenarioId → cardId` и выбирает узел.
   */
  private async revealFromQuery(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const courseId = params.get('courseId');
    if (!courseId) {
      return;
    }

    await this.store.reveal({
      courseId,
      programId: params.get('programId') ?? undefined,
      lessonId: params.get('lessonId') ?? undefined,
      scenarioId: params.get('scenarioId') ?? undefined,
      cardId: params.get('cardId') ?? undefined,
    });
  }

  /**
   * Обработка действий экспорта/импорта из ExportImportPanel.
   *
   * @remarks
   * Деlegates PDF/JSON экспорт в ExportService, импорт — через
   * ImportService.preview (dryRun) → ImportDialogService.open → ImportService.confirmImport.
   */
  protected async onExportImportAction(event: ExportImportRequestedEvent): Promise<void> {
    const node = this.store.selectedNode();
    if (!node || node.virtual) {
      return;
    }

    if (
      event.entityKind !== undefined &&
      event.entityId !== undefined &&
      (event.entityKind !== node.kind || event.entityId !== node.id)
    ) {
      this.snackBar.open('Выбранный узел изменился. Повторите действие.', 'Закрыть', {
        duration: 5000,
      });
      return;
    }

    switch (event.action) {
      case 'pdf-without-hints': {
        await this.exportPdf(node, false);
        break;
      }
      case 'pdf-with-hints': {
        await this.exportPdf(node, true);
        break;
      }
      case 'json': {
        const scope = this.buildExportScope(node);
        try {
          const result = await this.exportService.exportEntityJson(node.kind, node.id, { scope });
          this.showExportWarnings(result.warnings);
          this.snackBar.open('JSON пакет успешно выгружен', 'Закрыть', { duration: 3000 });
        } catch (error) {
          // Пользователь закрыл нативный диалог сохранения — это не ошибка.
          if (error instanceof ExportCancelledError) {
            return;
          }
          // ExportService уже выставил error() и показал error-toast, но для
          // v5-экспорта ошибка могла возникнуть до формирования Blob (например,
          // не удалось загрузить dependency closure). Показываем причину явно,
          // чтобы клик не выглядел «ничего не произошло».
          this.snackBar.open(
            this.exportService.error() ?? 'Не удалось выгрузить JSON-пакет',
            'Закрыть',
            { duration: 5000 },
          );
          this.logger.debug(
            'ContentExplorer: JSON export failed (handled by ExportService)',
            error,
          );
        }
        break;
      }
      case 'scorm': {
        const scope = this.buildExportScope(node);
        try {
          await this.exportService.exportScorm(node.kind, node.id, { scope });
          this.snackBar.open('SCORM пакет успешно выгружен', 'Закрыть', { duration: 3000 });
        } catch (error) {
          // Пользователь закрыл нативный диалог сохранения — это не ошибка.
          if (error instanceof ExportCancelledError) {
            return;
          }
          this.snackBar.open(
            this.exportService.error() ?? 'Не удалось выгрузить SCORM',
            'Закрыть',
            { duration: 5000 },
          );
          this.logger.debug(
            'ContentExplorer: SCORM export failed (handled by ExportService)',
            error,
          );
        }
        break;
      }
      case 'import': {
        if (event.file) {
          await this.handleImport(event.file, node);
        }
        break;
      }
      case 'import-scorm': {
        if (event.file) {
          await this.handleScormImport(node, event.file);
        }
        break;
      }
    }
  }

  /**
   * Импортирует SCORM ZIP-пакет: backend создаёт новый курс.
   *
   * @remarks
   * После успешного импорта дерево перечитывается с сервера
   * (`loadRoots`), чтобы новый курс появился в каталоге.
   */
  private async handleScormImport(node: ExplorerNode, file: File): Promise<void> {
    this.acting.set(true);
    try {
      const result = await this.scormImportService.import(file);
      const title = result.courseTitle || node.title();
      const counts =
        `программ: ${result.programCount ?? 0}, ` +
        `уроков: ${result.lessonCount ?? 0}, ` +
        `сценариев: ${result.scenarioCount ?? 0}, ` +
        `карточек: ${result.cardCount ?? 0}`;
      this.snackBar.open(`Курс «${title}» импортирован (${counts})`, 'Закрыть', {
        duration: 7000,
      });
      this.courseSearchService.clearGetByIdCache();
      await this.store.loadRoots();
    } catch (error) {
      this.logger.error('ContentExplorer: SCORM import failed', error);
      this.snackBar.open(getApiErrorMessage(error, 'Не удалось импортировать SCORM'), 'Закрыть', {
        duration: 6000,
      });
    } finally {
      this.acting.set(false);
    }
  }

  /**
   * Экспортирует выбранный узел в PDF.
   *
   * @param node — узел дерева, для которого строится scope.
   * @param withHints — включать ли ответы/подсказки.
   *
   * @remarks
   * Отмена нативного диалога сохранения не считается ошибкой и не
   * показывает сообщение об успехе.
   */
  private async exportPdf(node: ExplorerNode, withHints: boolean): Promise<void> {
    const scope = this.buildExportScope(node);
    try {
      const result = await this.exportService.export(node.kind, node.id, 'pdf', {
        includeHints: withHints,
        scope,
      });
      this.showExportWarnings(result.warnings);
      this.snackBar.open('PDF успешно выгружен', 'Закрыть', { duration: 3000 });
    } catch (error) {
      if (error instanceof ExportCancelledError) {
        return;
      }
      // ExportService уже показал error-toast; дублируем причину в snackbar,
      // чтобы клик не выглядел как «ничего не произошло».
      this.snackBar.open(this.exportService.error() ?? 'Не удалось выгрузить PDF', 'Закрыть', {
        duration: 5000,
      });
    }
  }

  /**
   * Показывает нефатальные предупреждения экспорта.
   *
   * @remarks
   * Например, `COURSE_LANGUAGE_PAIR_MISSING`: бандл отдан, но v4-экспорт
   * может упасть на обязательной языковой паре. Не скрываем такие сигналы.
   */
  private showExportWarnings(warnings?: readonly { code?: string; message?: string }[]): void {
    if (!warnings || warnings.length === 0) {
      return;
    }
    const text = warnings.map((warning) => warning.message || warning.code || 'EXPORT_WARNING');
    this.snackBar.open(`Экспорт с предупреждениями: ${text.join('; ')}`, 'Закрыть', {
      duration: 7000,
    });
  }

  /**
   * Строит область экспорта (PDF и JSON) из выбранного узла и его предков.
   *
   * @remarks
   * Payload карточки содержит только `{ kind }`, поэтому ID/названия предков
   * берутся из уже загруженного дерева (`store.pathOf`). Для course-корня
   * предков нет — `ancestors` не заполняется. Виртуальные узлы и сам узел
   * в `ancestors` не попадают.
   */
  private buildExportScope(node: ExplorerNode): ExportScope {
    const ancestors: NonNullable<ExportScope['ancestors']> = {};

    for (const ancestor of this.store.pathOf(node)) {
      if (ancestor.virtual) continue;
      if (ancestor.key === node.key) continue;

      const ref = { id: ancestor.id, title: ancestor.title() };
      switch (ancestor.kind) {
        case 'course':
          ancestors.course = ref;
          break;
        case 'program':
          ancestors.program = ref;
          break;
        case 'lesson':
          ancestors.lesson = ref;
          break;
        case 'scenario':
          ancestors.scenario = ref;
          break;
        default:
          break;
      }
    }

    const hasAncestors = Object.keys(ancestors).length > 0;
    return {
      kind: node.kind,
      id: node.id,
      title: node.title(),
      ...(hasAncestors ? { ancestors } : {}),
    };
  }

  /**
   * Выполняет импорт JSON-пакета: ACL → dryRun preview → подтверждение → backend import.
   *
   * @remarks
   * `target` — родитель выбранного узла. Для `course` target отсутствует
   * (создаётся новый курс). Для `card` target — родительский сценарий:
   * backend запрещает `CARD` в качестве target.
   */
  private async handleImport(file: File, node: ExplorerNode): Promise<void> {
    const target = this.buildImportTarget(node);
    if (!target) {
      this.snackBar.open('Не удалось определить целевой узел для импорта', 'Закрыть', {
        duration: 5000,
      });
      return;
    }

    this.acting.set(true);
    try {
      const allowed = await this.importService.canImport(target);
      if (!allowed) {
        this.snackBar.open('Недостаточно прав для импорта в выбранный узел', 'Закрыть', {
          duration: 5000,
        });
        return;
      }

      const preview = await this.importService.preview(file, target);
      if (!preview) {
        this.snackBar.open(this.importService.error() ?? 'Не удалось прочитать пакет', 'Закрыть', {
          duration: 5000,
        });
        return;
      }

      const confirmed = await this.importDialog.open(this.toImportDialogPreview(preview, node));
      if (!confirmed) {
        return;
      }

      const result = await this.importService.confirmImport(preview);
      const warningsCount = result.warnings?.length ?? 0;
      const suffix = warningsCount > 0 ? `, предупреждений: ${warningsCount}` : '';
      this.snackBar.open(`Импорт завершён: ${result.successCount} сущностей${suffix}`, 'Закрыть', {
        duration: 5000,
      });
      await this.refreshAfterImport(node);
    } catch (error) {
      this.logger.error('ContentExplorer: import failed', error);
      this.snackBar.open(this.importService.error() ?? 'Ошибка импорта', 'Закрыть', {
        duration: 5000,
      });
    } finally {
      this.acting.set(false);
    }
  }

  /** Собирает target для backend: ближайший родитель выбранного узла. */
  private buildImportTarget(node: ExplorerNode): ImportTarget | null {
    if (node.kind === 'course') {
      return { kind: 'course', id: node.id };
    }

    const path = this.store.pathOf(node);
    const findAncestor = (kind: ExplorerNode['kind']): ExplorerNode | null =>
      path.find(
        (candidate) => candidate.kind === kind && candidate.key !== node.key && !candidate.virtual,
      ) ?? null;

    const course = findAncestor('course');
    const program = findAncestor('program');
    const lesson = findAncestor('lesson');
    const scenario = findAncestor('scenario');

    switch (node.kind) {
      case 'program':
        return course ? { kind: 'program', courseId: course.id } : null;
      case 'lesson':
        return program ? { kind: 'lesson', courseId: course?.id, programId: program.id } : null;
      case 'scenario':
        return lesson
          ? {
              kind: 'scenario',
              courseId: course?.id,
              programId: program?.id,
              lessonId: lesson.id,
            }
          : null;
      case 'card':
        return scenario
          ? {
              kind: 'card',
              courseId: course?.id,
              programId: program?.id,
              lessonId: lesson?.id,
              scenarioId: scenario.id,
            }
          : null;
      default:
        return null;
    }
  }

  /** Адаптирует сервисное превью под диалог подтверждения. */
  private toImportDialogPreview(
    preview: ImportPreview,
    node: ExplorerNode,
  ): {
    courseTitle: string;
    programCount: number;
    lessonCount: number;
    scenarioCount: number;
    cardCount: number;
    fileSize?: number;
    version?: number;
    rootKind?: string;
    rootTitle?: string;
    targetTitle?: string;
    mode?: string;
    warnings?: string[];
    detached?: boolean;
    dryRun?: boolean;
  } {
    return {
      courseTitle: preview.rootTitle ?? node.title(),
      programCount: preview.entityCounts.program,
      lessonCount: preview.entityCounts.lesson,
      scenarioCount: preview.entityCounts.scenario,
      cardCount: preview.entityCounts.card,
      fileSize: preview.fileSize,
      version: preview.version,
      rootKind: preview.rootKind,
      rootTitle: preview.rootTitle,
      targetTitle: this.describeImportTarget(node, preview.target),
      mode: preview.mode,
      warnings: (preview.warnings ?? [])
        .map((warning) => warning.message || warning.code)
        .filter((message): message is string => Boolean(message)),
      detached: preview.detached,
      dryRun: preview.dryRun,
    };
  }

  /** Человекочитаемое описание целевого узла. */
  private describeImportTarget(node: ExplorerNode, target?: ImportTarget): string | undefined {
    if (!target || target.kind === 'course') {
      return 'Новый курс';
    }

    const parentKind: ExplorerNode['kind'] =
      node.kind === 'program'
        ? 'course'
        : node.kind === 'lesson'
          ? 'program'
          : node.kind === 'scenario'
            ? 'lesson'
            : 'scenario';
    const parent = this.store.pathOf(node).find((candidate) => candidate.kind === parentKind);
    return parent ? `${parentKind}: ${parent.title()}` : undefined;
  }

  /** Обновляет дерево после импорта: родитель выбранного узла или корни. */
  private async refreshAfterImport(node: ExplorerNode): Promise<void> {
    this.courseSearchService.clearGetByIdCache();

    if (node.kind === 'course') {
      await this.store.loadRoots();
      return;
    }

    const parentKind: ExplorerNode['kind'] =
      node.kind === 'program'
        ? 'course'
        : node.kind === 'lesson'
          ? 'program'
          : node.kind === 'scenario'
            ? 'lesson'
            : 'scenario';
    const parent = this.store.pathOf(node).find((candidate) => candidate.kind === parentKind);

    if (!parent) {
      await this.store.loadRoots();
      return;
    }

    parent.expanded.set(true);
    await this.store.refreshNode(parent);
  }
}
