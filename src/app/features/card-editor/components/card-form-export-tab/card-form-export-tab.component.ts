import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';

import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import {
  ExportCancelledError,
  ExportService,
} from '../../../../shared/export/services/export.service';

/**
 * Export tab for card editing.
 *
 * @remarks
 * Delegates PDF and JSON generation to `ExportService`, matching the
 * behaviour of the course/program/lesson/scenario dialogs. Exports reflect
 * the saved card, so an unsaved card prompts the user to save first.
 * SCORM доступен только для курса, поэтому для карточки используется JSON.
 */
@Component({
  selector: 'app-card-form-export-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './card-form-export-tab.component.html',
  styleUrl: './card-form-export-tab.component.scss',
})
export class CardFormExportTabComponent {
  private readonly exportService = inject(ExportService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly logger = inject(AppLoggerService);

  /**
   * Identifier of the saved card being edited.
   *
   * @remarks
   * `null` for a new, unsaved card — PDF export requires a persisted card.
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
}
