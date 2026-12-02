/**
 * General app feedback page.
 *
 * @remarks
 * The page itself only shows the current user's feedback history. The
 * submission form lives in `FeedbackFormDialogComponent` and is opened by the
 * «Оставить обращение» button through `FeedbackFormDialogService`, so it does
 * not take up a significant part of the page.
 *
 * Route: `/help/feedback`
 *
 * @example
 * ```html
 * <!-- In app.routes.ts -->
 * {
 *   path: 'help/feedback',
 *   loadComponent: () =>
 *     import('./help-feedback-page.component').then((m) => m.HelpFeedbackPageComponent),
 * }
 * ```
 */
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { FeedbackFormDialogService } from '../../entities/feedback/components/feedback-form-dialog/feedback-form-dialog.service';
import { MyFeedbackHistoryComponent } from '../../entities/feedback/components/my-feedback-history/my-feedback-history.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-help-feedback-page',
  imports: [MatButtonModule, MatIconModule, MyFeedbackHistoryComponent],
  templateUrl: './help-feedback-page.component.html',
  styleUrl: './help-feedback-page.component.scss',
})
export class HelpFeedbackPageComponent {
  private readonly feedbackFormDialog = inject(FeedbackFormDialogService);

  /**
   * Opens the feedback submission dialog.
   *
   * @remarks
   * On successful submission `FeedbackStore.createFeedback` reloads
   * `myFeedbacks`, so the history below updates automatically.
   */
  async openFeedbackDialog(): Promise<void> {
    await this.feedbackFormDialog.open();
  }
}
