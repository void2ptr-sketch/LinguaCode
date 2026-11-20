import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

import type { ExportAction, ExportDialogContext, ExportDialogResult } from './export-dialog.types';

/**
 * Parameterized export dialog for SCORM and import actions.
 *
 * @remarks
 * ExportDialogComponent renders a dynamic set of export buttons based on
 * the passed ExportDialogContext. It is used for SCORM export (placeholder
 * with confirmation) and import (preview + confirm).
 *
 * For main export (PDF, JSON), buttons call ExportService directly from
 * the export tab in builder dialogs — this dialog is only for SCORM and import.
 */
@Component({
  selector: 'app-export-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatDialogModule],
  templateUrl: './export-dialog.component.html',
  styleUrl: './export-dialog.component.scss',
})
export class ExportDialogComponent {
  private readonly dialogRef = inject<MatDialogRef<ExportDialogComponent, ExportDialogResult>>(
    MatDialogRef,
  );
  readonly data = inject<ExportDialogContext>(MAT_DIALOG_DATA);

  /** Computed list of export actions to display. */
  readonly actions = computed<ExportAction[]>(() => this.data.exportActions);

  /** Label for a given export action. */
  actionLabel(action: ExportAction): string {
    switch (action.type) {
      case 'pdf':
        return action.withHints ? 'PDF с ответами' : 'PDF без подсказок';
      case 'json':
        return action.version === 'v2' ? 'JSON (CourseBundle v2)' : 'JSON (CourseBundle v1)';
      case 'scorm':
        return 'SCORM / xAPI';
      case 'import':
        return 'Импорт JSON';
    }
  }

  /** Icon for a given export action. */
  actionIcon(action: ExportAction): string {
    switch (action.type) {
      case 'pdf':
        return 'picture_as_pdf';
      case 'json':
        return 'file_download';
      case 'scorm':
        return 'cloud_download';
      case 'import':
        return 'file_upload';
    }
  }

  /** Handles export action selection. */
  onAction(action: ExportAction): void {
    this.dialogRef.close(action);
  }

  /** Cancels the dialog. */
  onCancel(): void {
    this.dialogRef.close();
  }
}
