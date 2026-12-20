import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import { ContentHierarchyService } from '../../../../entities/content-hierarchy';
import { LanguagePairsApiService } from '../../../../entities/language-pair/api';
import type { LanguagePairDto } from '../../../../entities/language-pair/api';
import { CourseBuilderStore } from '../../services/course-builder.store';
import {
  ExportCancelledError,
  ExportService,
} from '../../../../shared/export/services/export.service';
import {
  courseToFormDraft,
  emptyCourseFormDraft,
  serializeCourseFormDraft,
} from '../../utils/course-form-draft.utils';
import { CourseFormComponent } from '../course-form/course-form.component';
import type {
  CourseBuilderDialogData,
  CourseBuilderDialogResult,
} from './course-builder-dialog.types';
import type { CourseFormDraft } from '../../types';
import { extractEntitiesFromBundle } from '../../utils/course-bundle-import.utils';
import { validateCourseBundle } from '../../../../entities/course/utils/course-bundle.utils';
import type { CourseBundleTyped } from '../../../../entities/course/utils/course-bundle.types';
import type { Course } from '../../../../entities/course/model';
import type { ExportImportRequestedEvent } from '../../../../shared/export/ui/export-import-panel';
import { ImportDialogService } from '../../../../shared/export/ui/import-dialog/import-dialog.service';
import type { ImportPreview } from '../../../../shared/export/ui/export-dialog/export-dialog.types';
import { ScormImportService } from '../../../../entities/course/api/scorm-import.service';
import { getApiErrorMessage } from '../../../../shared/api/api-error.utils';

/**
 * Modal dialog component for creating and editing courses.
 *
 * Provides a full interface for course form management, including PDF export
 * with or without answer hints. Tracks dirty state to detect unsaved changes.
 *
 * @remarks
 * Receives mode and optional courseId via `MAT_DIALOG_DATA` injection.
 * Uses `CourseBuilderStore` for state management and `ExportService` for PDF generation.
 * @see CourseBuilderDialogData
 * @see CourseBuilderDialogResult
 */
@Component({
  selector: 'app-course-builder-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule, CourseFormComponent],
  providers: [ContentHierarchyService],
  templateUrl: './course-builder-dialog.component.html',
  styleUrl: './course-builder-dialog.component.scss',
})
export class CourseBuilderDialogComponent implements OnInit {
  private readonly dialogRef =
    inject<MatDialogRef<CourseBuilderDialogComponent, CourseBuilderDialogResult>>(MatDialogRef);
  private readonly exportService = inject(ExportService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly logger = inject(AppLoggerService);
  private readonly languagePairsApi = inject(LanguagePairsApiService);
  private readonly importDialog = inject(ImportDialogService);
  private readonly scormImportService = inject(ScormImportService);
  readonly data = inject<CourseBuilderDialogData>(MAT_DIALOG_DATA);
  readonly store = inject(CourseBuilderStore);

  /** Available language pairs from the registry. */
  readonly languagePairs = signal<readonly LanguagePairDto[]>([]);

  /**
   * Current course form draft being edited or created.
   *
   * Updated by `CourseFormComponent` through the `draftChange` event.
   */
  readonly draft = signal<CourseFormDraft>(emptyCourseFormDraft());
  /** Internal snapshot of the initial draft for dirty state tracking. */
  private readonly initialSnapshot = signal('');

  /**
   * Whether the draft has unsaved changes compared to the initial snapshot.
   *
   * @remarks
   * Used to prompt users before closing the dialog with unsaved changes.
   */
  readonly dirty = computed(
    () => serializeCourseFormDraft(this.draft()) !== this.initialSnapshot(),
  );

  /**
   * Whether the dialog is editable.
   *
   * @remarks
   * Editable when the store allows editing, or when the dialog was opened
   * with `forceEdit` (content explorer flow). Backend permissions are still
   * enforced on save.
   */
  readonly isEditable = computed(() => !this.store.isReadOnly() || this.data.forceEdit === true);

  /**
   * Dynamic dialog title based on the current mode.
   *
   * @remarks
   * Returns "Новый курс" for create mode, "Просмотр курса" for read-only edit,
   * and "Редактирование курса" for writable edit mode.
   */
  readonly title = computed(() => {
    if (this.data.mode === 'create') {
      return 'Новый курс';
    }

    return this.isEditable() ? 'Редактирование курса' : 'Просмотр курса';
  });

  async ngOnInit(): Promise<void> {
    // Загрузить языковые пары до инициализации формы
    await this.loadLanguagePairs();

    if (this.data.mode === 'create') {
      this.store.startCreate();
      const nextDraft = emptyCourseFormDraft();
      this.draft.set(nextDraft);
      this.initialSnapshot.set(serializeCourseFormDraft(nextDraft));
      return;
    }

    await this.store.startEdit(this.data.courseId);
    const course = this.store.editingCourse();
    if (!course) {
      this.dialogRef.close(undefined);
      return;
    }

    const nextDraft = courseToFormDraft(course);
    this.draft.set(nextDraft);
    this.initialSnapshot.set(serializeCourseFormDraft(nextDraft));
  }

  private async loadLanguagePairs(): Promise<void> {
    try {
      const pairs = await this.languagePairsApi.listAll();
      this.languagePairs.set(pairs);
    } catch {
      this.languagePairs.set([]);
    }
  }

  /**
   * Updates the current draft with the provided form data.
   *
   * Called by `CourseFormComponent` when the user makes changes to the form.
   *
   * @param nextDraft — The updated course form draft.
   */
  updateDraft(nextDraft: CourseFormDraft): void {
    this.draft.set(nextDraft);
  }

  /**
   * Saves the current course — creates a new one or updates an existing one.
   *
   * @remarks
   * In create mode, calls `CourseBuilderStore.createCourse()`.
   * In edit mode, calls `CourseBuilderStore.updateCourse()`.
   * Closes the dialog with `{ saved: true }` on success.
   */
  async saveCourse(): Promise<void> {
    const saved =
      this.data.mode === 'create'
        ? await this.store.createCourse(this.draft())
        : await this.store.updateCourse(this.data.courseId, this.draft());

    if (saved) {
      this.dialogRef.close({ saved: true });
    }
  }

  /**
   * Handles export/import requests from the course form's ExportImportPanel.
   *
   * @param event — The action requested via ExportImportPanel.
   * @remarks
   * PDF, JSON and SCORM exports are implemented.
   */
  async onActionRequested(event: ExportImportRequestedEvent): Promise<void> {
    const course = this.store.editingCourse();
    if (!course) {
      this.snackBar.open('Курс не загружен', 'Закрыть', { duration: 3000 });
      return;
    }

    // ── PDF export ──
    if (event.action === 'pdf-without-hints' || event.action === 'pdf-with-hints') {
      const withHints = event.action === 'pdf-with-hints';
      // Название берём из формы (актуальный ввод), fallback — сохранённый курс.
      // Имя PDF-файла должно совпадать с названием, а не с ID курса.
      const courseTitle = String(this.draft().title ?? '').trim() || course.title;
      try {
        await this.exportService.exportCoursePdf(course.id, withHints, courseTitle);
        this.snackBar.open('PDF успешно выгружен', 'Закрыть', { duration: 3000 });
      } catch (err) {
        // Пользователь закрыл нативный диалог сохранения — это не ошибка.
        if (err instanceof ExportCancelledError) {
          return;
        }
        this.logger.error('PDF export failed', err);
        this.snackBar.open('Ошибка при выгрузке PDF', 'Закрыть', { duration: 5000 });
      }
      return;
    }

    // ── JSON export ──
    if (event.action === 'json') {
      // Название из формы нужно передать в scope ДО открытия нативного
      // диалога сохранения: ExportService открывает picker в начале export(),
      // и только scope.title даёт предзаполненное имя файла.
      const courseTitle = String(this.draft().title ?? '').trim() || course.title;
      try {
        // Используем общий ExportService (CourseBundle v4), а не legacy v2 из
        // store: он умеет добирать иерархию, если `/courses/{id}/bundle`
        // вернул пустые коллекции, и совпадает с экспортом Проводника контента.
        // Сохранение файла (нативный диалог) выполняет сам ExportService —
        // повторно скачивать Blob здесь нельзя: браузер блокирует вторую
        // автоматическую загрузку, и файл «теряется».
        await this.exportService.exportEntityJson('course', course.id, {
          bundleVersion: 'v4',
          scope: { kind: 'course', id: course.id, title: courseTitle },
        });
        this.snackBar.open('JSON пакет успешно выгружен', 'Закрыть', { duration: 3000 });
      } catch (err) {
        // Пользователь закрыл нативный диалог сохранения — это не ошибка.
        if (err instanceof ExportCancelledError) {
          return;
        }
        this.logger.error('JSON export failed', err);
        const message = this.exportService.error() || 'Ошибка при выгрузке JSON';
        this.snackBar.open(message, 'Закрыть', { duration: 5000 });
      }
      return;
    }

    // ── SCORM export (backend) ──
    if (event.action === 'scorm') {
      const courseTitle = String(this.draft().title ?? '').trim() || course.title;
      try {
        await this.exportService.exportScorm('course', course.id, {
          scope: { kind: 'course', id: course.id, title: courseTitle },
        });
        this.snackBar.open('SCORM пакет успешно выгружен', 'Закрыть', { duration: 3000 });
      } catch (err) {
        // Пользователь закрыл нативный диалог сохранения — это не ошибка.
        if (err instanceof ExportCancelledError) {
          return;
        }
        this.logger.error('SCORM export failed', err);
        const message = this.exportService.error() || 'Ошибка при выгрузке SCORM';
        this.snackBar.open(message, 'Закрыть', { duration: 5000 });
      }
      return;
    }

    // ── Import ──
    if (event.action === 'import' && event.file) {
      await this.handleImport(event.file);
      return;
    }

    // ── SCORM import (создаёт новый курс) ──
    if (event.action === 'import-scorm' && event.file) {
      await this.handleScormImport(event.file);
    }
  }

  /**
   * Импортирует SCORM ZIP-пакет.
   *
   * @param file — ZIP-архив SCORM-пакета.
   * @remarks
   * Импорт всегда создаёт **новый** курс, поэтому после успеха диалог
   * закрывается с `{ saved: true, imported: true }`, а вызывающая сторона
   * перечитывает список/дерево курсов.
   */
  private async handleScormImport(file: File): Promise<void> {
    try {
      const result = await this.scormImportService.import(file);
      const title = result.courseTitle || 'Курс';
      const counts =
        `программ: ${result.programCount ?? 0}, ` +
        `уроков: ${result.lessonCount ?? 0}, ` +
        `сценариев: ${result.scenarioCount ?? 0}, ` +
        `карточек: ${result.cardCount ?? 0}`;
      this.snackBar.open(`Курс «${title}» импортирован из SCORM (${counts})`, 'Закрыть', {
        duration: 7000,
      });
      await this.store.loadList();
      this.dialogRef.close({ saved: true, imported: true });
    } catch (error) {
      this.logger.error('SCORM import failed', error);
      this.snackBar.open(getApiErrorMessage(error, 'Ошибка при импорте SCORM'), 'Закрыть', {
        duration: 6000,
      });
    }
  }

  /**
   * Handles import requests from the course form's Import section.
   *
   * @param file — The JSON file selected by the user.
   */
  private async handleImport(file: File): Promise<void> {
    const text = await file.text();
    const preview = await this.parseBundlePreview(text, file.size);
    if (!preview) {
      this.snackBar.open('Не удалось прочитать пакет', 'Закрыть', { duration: 3000 });
      return;
    }

    const confirmed = await this.importDialog.open(preview);
    if (!confirmed) return;

    const success = await this.store.importCourseBundle(text);
    if (success) {
      this.snackBar.open('Курс успешно импортирован', 'Закрыть', { duration: 3000 });
      await this.store.loadList();
      this.dialogRef.close();
    } else {
      const err = this.store.exportError();
      this.snackBar.open(err || 'Ошибка при импорте', 'Закрыть', { duration: 5000 });
    }
  }

  /**
   * Parses a bundle JSON string and returns a preview for the confirmation dialog.
   *
   * @param json — The JSON string of the bundle.
   * @param fileSize — File size in bytes (for warning about localStorage limits).
   * @returns Preview data, or `null` if parsing/validation fails.
   * @private
   */
  private async parseBundlePreview(json: string, fileSize?: number): Promise<ImportPreview | null> {
    try {
      const parsed = JSON.parse(json) as CourseBundleTyped;
      const validation = validateCourseBundle(parsed);
      if (!validation.valid) return null;

      const extracted = extractEntitiesFromBundle(parsed);
      if (!extracted) return null;

      const course = Object.values(extracted.courses)[0] as Course;
      return {
        courseTitle: course.title,
        programCount: Object.keys(extracted.programs).length,
        lessonCount: Object.keys(extracted.lessons).length,
        scenarioCount: Object.keys(extracted.scenarios).length,
        cardCount: Object.keys(extracted.cards).length,
        fileSize,
      };
    } catch {
      return null;
    }
  }

  /**
   * Closes the dialog without saving.
   *
   * @remarks
   * Returns `undefined` to indicate no changes were saved.
   */
  close(): void {
    this.dialogRef.close(undefined);
  }
}
