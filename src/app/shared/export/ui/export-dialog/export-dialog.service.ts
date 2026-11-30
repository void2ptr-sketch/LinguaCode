import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';

import { ExportDialogComponent } from './export-dialog.component';
import type { ExportDialogContext, ExportDialogResult } from './export-dialog.types';

/**
 * Service for opening the export dialog.
 *
 * @remarks
 * ExportDialogService opens a parameterized dialog that renders export buttons
 * based on the provided ExportDialogContext. Used for SCORM export (placeholder
 * with confirmation) and import preview.
 */
@Injectable({ providedIn: 'root' })
export class ExportDialogService {
  private readonly dialog = inject(MatDialog);

  /**
   * Opens the export dialog.
   *
   * @param context — Export dialog context with entity kind and action list.
   * @returns Promise that resolves to the selected ExportAction, or `undefined` if cancelled.
   */
  open(context: ExportDialogContext): Promise<ExportDialogResult> {
    return new Promise<ExportDialogResult>((resolve) => {
      const ref = this.dialog.open(ExportDialogComponent, {
        data: context,
        maxWidth: '400px',
        width: '90vw',
      });

      ref.afterClosed().subscribe((result) => resolve(result));
    });
  }
}
