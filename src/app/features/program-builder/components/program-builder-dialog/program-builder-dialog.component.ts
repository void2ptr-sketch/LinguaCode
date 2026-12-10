import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';

import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import {
  ExportCancelledError,
  ExportService,
} from '../../../../shared/export/services/export.service';
import { CardEditorDiscardDialogComponent } from '../../../../shared/ui/dialogs';
import { ContentHierarchyService } from '../../../../entities/content-hierarchy';
import { LanguagePairsApiService } from '../../../../entities/language-pair/api';
import type { LanguagePairDto } from '../../../../entities/language-pair/api';
import { CourseSearchService } from '../../../../entities/course';
import type { CourseIndexEntry } from '../../../../entities/course/model';
import { ProgramBuilderStore } from '../../services/program-builder.store';
import {
  emptyProgramFormDraft,
  programToFormDraft,
  serializeProgramFormDraft,
} from '../../utils/program-form-draft.utils';
import { ProgramFormComponent } from '../program-form/program-form.component';
import type {
  ProgramBuilderDialogData,
  ProgramBuilderDialogResult,
} from './program-builder-dialog.types';
import type { ProgramFormDraft } from '../../types';
import type { ExportImportRequestedEvent } from '../../../../shared/export/ui/export-import-panel';

/**
 * Modal dialog component for creating and editing programs.
 *
 * Tracks dirty state to detect unsaved changes and prompts for confirmation
 * before closing with unsaved edits.
 *
 * @remarks
 * Receives mode and optional `programId`/`courseId` via `MAT_DIALOG_DATA` injection.
 * Uses `ProgramBuilderStore` for state management.
 * @see ProgramBuilderDialogData
 * @see ProgramBuilderDialogResult
 */
@Component({
  selector: 'app-program-builder-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule, ProgramFormComponent],
  providers: [ContentHierarchyService],
  templateUrl: './program-builder-dialog.component.html',
  styleUrl: './program-builder-dialog.component.scss',
})
export class ProgramBuilderDialogComponent implements OnInit {
  private readonly dialogRef =
    inject<MatDialogRef<ProgramBuilderDialogComponent, ProgramBuilderDialogResult>>(MatDialogRef);
  private readonly dialog = inject(MatDialog);
  readonly data = inject<ProgramBuilderDialogData>(MAT_DIALOG_DATA);
  readonly store = inject(ProgramBuilderStore);
  private readonly snackBar = inject(MatSnackBar);
  private readonly logger = inject(AppLoggerService);
  private readonly exportService = inject(ExportService);
  private readonly languagePairsApi = inject(LanguagePairsApiService);
  private readonly courseSearch = inject(CourseSearchService);

  /**
   * Current program form draft being edited or created.
   *
   * Updated by `ProgramFormComponent` through the `draftChange` event.
   */
  readonly draft = signal<ProgramFormDraft>(emptyProgramFormDraft());
  /** Internal snapshot of the initial draft for dirty state tracking. */
  private readonly initialSnapshot = signal('');

  /**
   * Whether the draft has unsaved changes compared to the initial snapshot.
   *
   * @remarks
   * Used to prompt users before closing the dialog with unsaved changes.
   */
  readonly dirty = computed(
    () => serializeProgramFormDraft(this.draft()) !== this.initialSnapshot(),
  );

  /**
   * Dynamic dialog title based on the current mode.
   *
   * @remarks
   * Returns "Новая программа" for create mode, "Просмотр программы" for
   * read-only edit, and "Редактирование программы" for writable edit mode.
   */
  readonly title = computed(() => {
    if (this.data.mode === 'create') {
      return 'Новая программа';
    }

    return this.store.isReadOnly() ? 'Просмотр программы' : 'Редактирование программы';
  });

  /** Available language pairs from the registry. */
  readonly languagePairs = signal<readonly LanguagePairDto[]>([]);
  /** Available courses for the course selector. */
  readonly courses = signal<readonly CourseIndexEntry[]>([]);

  async ngOnInit(): Promise<void> {
    // Загрузить языковые пары и курсы до инициализации формы
    await this.loadLanguagePairs();
    await this.loadCourses();

    if (this.data.mode === 'create') {
      this.store.startCreate(this.data.courseId);
      const nextDraft = emptyProgramFormDraft(this.data.courseId);
      this.draft.set(nextDraft);
      this.initialSnapshot.set(serializeProgramFormDraft(nextDraft));
      return;
    }

    await this.store.startEdit(this.data.programId ?? '');
    const program = this.store.editingProgram();
    if (!program) {
      this.dialogRef.close(undefined);
      return;
    }

    const nextDraft = programToFormDraft(program);
    this.draft.set(nextDraft);
    this.initialSnapshot.set(serializeProgramFormDraft(nextDraft));
  }

  private async loadLanguagePairs(): Promise<void> {
    try {
      const pairs = await this.languagePairsApi.listAll();
      this.languagePairs.set(pairs);
    } catch {
      this.languagePairs.set([]);
    }
  }

  private async loadCourses(): Promise<void> {
    try {
      const page = await this.courseSearch.search({
        scope: 'all',
        page: { page: 0, pageSize: 100 },
      });
      this.courses.set(page.items);
    } catch {
      this.courses.set([]);
    }
  }

  /**
   * Updates the current draft with the provided form data.
   *
   * Called by `ProgramFormComponent` when the user makes changes to the form.
   *
   * @param nextDraft — The updated program form draft.
   */
  updateDraft(nextDraft: ProgramFormDraft): void {
    this.draft.set(nextDraft);
  }

  /**
   * Saves the current program — creates a new one or updates an existing one.
   *
   * @remarks
   * In create mode, calls `ProgramBuilderStore.createProgram()`.
   * In edit mode, calls `ProgramBuilderStore.updateProgram()`.
   * Closes the dialog with `{ saved: true }` on success.
   */
  async saveProgram(): Promise<void> {
    const draft = this.draft();
    const saved =
      this.data.mode === 'create'
        ? await this.store.createProgram(draft)
        : await this.store.updateProgram(this.data.programId ?? '', draft);

    if (saved) {
      this.dialogRef.close({ saved: true, courseId: draft.courseId });
    }
  }

  /**
   * Cancels the current edit and closes the dialog.
   *
   * @remarks
   * Prompts for confirmation if the draft has unsaved changes.
   * Closes the dialog with `{ saved: false }` on confirmation.
   */
  async cancel(): Promise<void> {
    if (!(await this.confirmClose())) {
      return;
    }

    this.dialogRef.close({ saved: false });
  }

  private async confirmClose(): Promise<boolean> {
    if (!this.dirty()) {
      return true;
    }

    const ref = this.dialog.open(CardEditorDiscardDialogComponent, {
      width: 'min(24rem, 96vw)',
      autoFocus: 'first-titled-element',
    });

    return (await firstValueFrom(ref.afterClosed())) === true;
  }

  /**
   * Handles export/import requests from the program form's ExportImportPanel.
   *
   * @param event — The action requested via ExportImportPanel.
   * @remarks
   * PDF, JSON and SCORM exports are implemented; import remains a placeholder.
   */
  async onActionRequested(event: ExportImportRequestedEvent): Promise<void> {
    const program = this.store.editingProgram();
    if (!program) {
      this.snackBar.open('Программа не загружена', 'Закрыть', { duration: 3000 });
      return;
    }

    switch (event.action) {
      case 'pdf-without-hints':
      case 'pdf-with-hints': {
        const withHints = event.action === 'pdf-with-hints';
        // Название берём из формы (актуальный ввод), fallback — сохранённая программа.
        // Имя PDF-файла должно совпадать с названием, а не с ID.
        const programTitle = String(this.draft().title ?? '').trim() || program.title;
        try {
          await this.exportService.exportEntityPdf('program', program.id, withHints, programTitle);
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

      case 'json': {
        // Название из формы (актуальный ввод) попадает в имя файла и scope —
        // как в PDF-экспорте и в Проводнике контента.
        const programTitle = String(this.draft().title ?? '').trim() || program.title;
        try {
          await this.exportService.exportEntityJson('program', program.id, {
            scope: { kind: 'program', id: program.id, title: programTitle },
          });
          this.snackBar.open('JSON пакет успешно выгружен', 'Закрыть', { duration: 3000 });
        } catch (err) {
          // Пользователь закрыл нативный диалог сохранения — это не ошибка.
          if (err instanceof ExportCancelledError) {
            return;
          }
          this.logger.error('JSON export failed', err);
          this.snackBar.open('Ошибка при выгрузке JSON', 'Закрыть', { duration: 5000 });
        }
        return;
      }

      case 'scorm': {
        const programTitle = String(this.draft().title ?? '').trim() || program.title;
        try {
          await this.exportService.exportScorm('program', program.id, {
            scope: { kind: 'program', id: program.id, title: programTitle },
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

      case 'import': {
        this.snackBar.open('Импорт JSON — в разработке', 'Закрыть', { duration: 3000 });
        return;
      }
    }
  }
}
