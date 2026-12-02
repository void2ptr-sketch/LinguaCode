import { inject, Injectable } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import { FeedbackFormDialogComponent } from './feedback-form-dialog.component';
import type { FeedbackFormDialogResult } from './feedback-form-dialog.component';

/**
 * Service for opening the general app feedback form dialog.
 *
 * @remarks
 * Used by `/help/feedback`: the page shows only the user's feedback history
 * and opens the submission form on demand, so the form does not take up a
 * significant part of the page.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackFormDialogService {
  private readonly dialog = inject(MatDialog);

  private activeRef: MatDialogRef<
    FeedbackFormDialogComponent,
    FeedbackFormDialogResult | undefined
  > | null = null;

  /**
   * Opens the feedback form dialog.
   *
   * @returns Promise resolving to `{ submitted: true }` when the form was
   * submitted, or `undefined` when the dialog was cancelled or is already open.
   */
  open(): Promise<FeedbackFormDialogResult | undefined> {
    // Guard against duplicate dialogs (double click on the trigger button).
    if (this.activeRef) {
      return Promise.resolve(undefined);
    }

    this.activeRef = this.dialog.open(FeedbackFormDialogComponent, {
      panelClass: 'feedback-form-dialog',
      width: 'min(36rem, 96vw)',
      maxWidth: '96vw',
      maxHeight: '90vh',
      disableClose: true,
      autoFocus: 'first-titled-element',
    });

    return firstValueFrom(this.activeRef.afterClosed()).finally(() => {
      this.activeRef = null;
    });
  }
}
