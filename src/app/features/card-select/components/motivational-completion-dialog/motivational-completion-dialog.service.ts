import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import type { Observable } from 'rxjs';
import type {
  CompletionDialogAction,
  CompletionSummary,
  MotivationalCompletionDialogData,
} from '../../types';
import { MotivationalCompletionDialogComponent } from './motivational-completion-dialog.component';

/**
 * Opens the motivational completion dialog.
 *
 * @remarks
 * Owns the `MatDialog.open` call and result typing, following the project's
 * component + companion service dialog pattern.
 */
@Injectable({ providedIn: 'root' })
export class MotivationalCompletionDialogService {
  private readonly dialog = inject(MatDialog);

  /**
   * Opens the dialog for the given completion summary.
   *
   * @param summary - Aggregated completion summary to render.
   * @returns Observable emitting the chosen action, or `undefined` when closed
   * via Esc / backdrop.
   */
  open(summary: CompletionSummary): Observable<CompletionDialogAction | undefined> {
    const ref = this.dialog.open<
      MotivationalCompletionDialogComponent,
      MotivationalCompletionDialogData,
      CompletionDialogAction
    >(MotivationalCompletionDialogComponent, {
      data: { summary },
      width: '100%',
      maxWidth: '720px',
      panelClass: 'motivational-completion-dialog-panel',
      autoFocus: 'dialog',
    });

    return ref.afterClosed();
  }
}
