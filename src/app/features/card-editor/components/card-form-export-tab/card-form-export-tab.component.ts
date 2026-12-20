import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { getApiErrorMessage } from '../../../../shared/api/api-error.utils';
import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import {
  ExportCancelledError,
  ExportService,
} from '../../../../shared/export/services/export.service';
import { ImportService } from '../../../../shared/export/services/import.service';
import type { ImportPreview, ImportTarget } from '../../../../shared/export/types';
import type { ImportPreview as ImportDialogPreview } from '../../../../shared/export/ui/export-dialog/export-dialog.types';
import { ImportDialogService } from '../../../../shared/export/ui/import-dialog/import-dialog.service';
import {
  ExportImportPanelComponent,
  type ExportImportRequestedEvent,
} from '../../../../shared/export/ui/export-import-panel';

/**
 * Export tab for card editing.
 *
 * @remarks
 * Renders the shared `ExportImportPanel` in `tab` mode so the card dialog
 * looks and behaves exactly like the course/program/lesson/scenario dialogs:
 * PDF buttons on top, then a row with «JSON (CourseBundle)» followed by
 * «Импорт JSON (CourseBundle)».
 *
 * Delegates PDF and JSON generation to `ExportService`, and bundle import to
 * `ImportService` + `ImportDialogService`. Exports reflect the saved card, so
 * an unsaved card prompts the user to save first. SCORM доступен только для
 * курса, поэтому для карточки используется JSON.
 */
@Component({
  selector: 'app-card-form-export-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ExportImportPanelComponent],
  templateUrl: './card-form-export-tab.component.html',
  styleUrl: './card-form-export-tab.component.scss',
})
export class CardFormExportTabComponent {
  private readonly exportService = inject(ExportService);
  private readonly importService = inject(ImportService);
  private readonly importDialog = inject(ImportDialogService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly logger = inject(AppLoggerService);

  /**
   * Identifier of the saved card being edited.
   *
   * @remarks
   * `null` for a new, unsaved card — PDF/JSON export requires a persisted card.
   */
  readonly entityId = input<string | null>(null);

  /**
   * Title used for the PDF document heading and file name.
   *
   * @remarks
   * Passed from the live form draft so the file name matches the current title
   * instead of falling back to the card ID.
   */
  readonly documentTitle = input<string>('');

  /** Ancestor IDs used to resolve the attach target for bundle import. */
  readonly courseId = input<string | null>(null);
  readonly programId = input<string | null>(null);
  readonly lessonId = input<string | null>(null);
  readonly scenarioId = input<string | null>(null);

  /** Routes an action emitted by the shared export/import panel. */
  onActionRequested(event: ExportImportRequestedEvent): void {
    switch (event.action) {
      case 'pdf-without-hints':
        this.onExportPdfWithoutHints();
        break;
      case 'pdf-with-hints':
        this.onExportPdfWithAnswers();
        break;
      case 'json':
        this.onExportJson();
        break;
      case 'import':
        if (event.file) {
          void this.importBundle(event.file);
        }
        break;
      default:
        break;
    }
  }

  /** Exports the card to PDF without hints/answers. */
  onExportPdfWithoutHints(): void {
    void this.exportPdf(false);
  }

  /** Exports the card to PDF with hints/answers. */
  onExportPdfWithAnswers(): void {
    void this.exportPdf(true);
  }

  /**
   * Exports the card to a JSON bundle (CourseBundle).
   *
   * @remarks
   * SCORM доступен только для курса, поэтому карточка выгружается
   * в JSON-пакете. Несохранённую карточку экспортировать нельзя.
   */
  onExportJson(): void {
    void this.exportJson();
  }

  /** Runs the card JSON export. */
  private async exportJson(): Promise<void> {
    const cardId = this.entityId();
    if (!cardId) {
      this.snackBar.open('Сначала сохраните карточку', 'Закрыть', { duration: 3000 });
      return;
    }

    const title = String(this.documentTitle() ?? '').trim();
    try {
      await this.exportService.exportEntityJson('card', cardId, {
        scope: { kind: 'card', id: cardId, title: title.length > 0 ? title : cardId },
      });
      this.snackBar.open('JSON пакет успешно выгружен', 'Закрыть', { duration: 3000 });
    } catch (err) {
      // Закрытие нативного диалога сохранения — не ошибка.
      if (err instanceof ExportCancelledError) {
        return;
      }
      this.logger.error('Card JSON export failed', err);
      const message = this.exportService.error() || 'Ошибка при выгрузке JSON';
      this.snackBar.open(message, 'Закрыть', { duration: 5000 });
    }
  }

  /**
   * Runs the card PDF export.
   *
   * @param withHints — include hints/answers in the generated document.
   */
  private async exportPdf(withHints: boolean): Promise<void> {
    const cardId = this.entityId();
    if (!cardId) {
      this.snackBar.open('Сначала сохраните карточку', 'Закрыть', { duration: 3000 });
      return;
    }

    const title = String(this.documentTitle() ?? '').trim();
    try {
      await this.exportService.exportEntityPdf(
        'card',
        cardId,
        withHints,
        title.length > 0 ? title : undefined,
      );
      this.snackBar.open('PDF успешно выгружен', 'Закрыть', { duration: 3000 });
    } catch (err) {
      // Закрытие нативного диалога сохранения — не ошибка.
      if (err instanceof ExportCancelledError) {
        return;
      }
      this.logger.error('Card PDF export failed', err);
      this.snackBar.open('Ошибка при выгрузке PDF', 'Закрыть', { duration: 5000 });
    }
  }

  /**
   * Imports a CourseBundle JSON into the card's scenario.
   *
   * @remarks
   * Backend запрещает `CARD` в качестве target, поэтому импорт выполняется
   * в родительский сценарий. Без сценария импорт невозможен — показываем
   * подсказку пользователю.
   */
  private async importBundle(file: File): Promise<void> {
    const target = this.buildImportTarget();
    if (!target) {
      this.snackBar.open('Не удалось определить сценарий для импорта карточки', 'Закрыть', {
        duration: 5000,
      });
      return;
    }

    try {
      const allowed = await this.importService.canImport(target);
      if (!allowed) {
        this.snackBar.open('Недостаточно прав для импорта в выбранный сценарий', 'Закрыть', {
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

      const confirmed = await this.importDialog.open(this.toDialogPreview(preview));
      if (!confirmed) {
        return;
      }

      const result = await this.importService.confirmImport(preview);
      const warningsCount = result.warnings?.length ?? 0;
      const suffix = warningsCount > 0 ? `, предупреждений: ${warningsCount}` : '';
      this.snackBar.open(`Импорт завершён: ${result.successCount} сущностей${suffix}`, 'Закрыть', {
        duration: 5000,
      });
    } catch (err) {
      this.logger.error('Card import failed', err);
      this.snackBar.open(
        this.importService.error() ?? getApiErrorMessage(err, 'Ошибка импорта'),
        'Закрыть',
        { duration: 5000 },
      );
    }
  }

  /** Builds the attach-import target from the card's ancestors. */
  private buildImportTarget(): ImportTarget | null {
    const scenarioId = String(this.scenarioId() ?? '').trim();
    if (!scenarioId) {
      return null;
    }

    const target: ImportTarget = { kind: 'card', scenarioId };

    const courseId = String(this.courseId() ?? '').trim();
    if (courseId) {
      target.courseId = courseId;
    }
    const programId = String(this.programId() ?? '').trim();
    if (programId) {
      target.programId = programId;
    }
    const lessonId = String(this.lessonId() ?? '').trim();
    if (lessonId) {
      target.lessonId = lessonId;
    }

    return target;
  }

  /** Adapts the service preview to the confirmation dialog shape. */
  private toDialogPreview(preview: ImportPreview): ImportDialogPreview {
    const title = String(this.documentTitle() ?? '').trim();
    return {
      courseTitle: preview.rootTitle ?? title,
      programCount: preview.entityCounts.program,
      lessonCount: preview.entityCounts.lesson,
      scenarioCount: preview.entityCounts.scenario,
      cardCount: preview.entityCounts.card,
      fileSize: preview.fileSize,
      version: preview.version,
      rootKind: preview.rootKind,
      rootTitle: preview.rootTitle,
      targetTitle: title,
      mode: preview.mode,
      warnings: (preview.warnings ?? [])
        .map((warning) => warning.message || warning.code)
        .filter((message): message is string => Boolean(message)),
      detached: preview.detached,
      dryRun: preview.dryRun,
    };
  }
}
