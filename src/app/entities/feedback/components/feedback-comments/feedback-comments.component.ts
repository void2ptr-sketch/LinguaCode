/**
 * Presentational clarification thread for a feedback entry.
 *
 * @remarks
 * Renders the list of comments (owner, content author and admin can read them)
 * and, when `canComment` is `true`, a textarea plus a submit button. Has no
 * dependency on `FeedbackStore`, so the card and any hosting list stay
 * presentational — the parent decides whether a comment may be added.
 */
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { relativeTime } from '../../lib/feedback-status';
import type { FeedbackComment } from '../../models/feedback.types';

/** Maximum comment length accepted by the backend. */
const MAX_COMMENT_LENGTH = 1000;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-feedback-comments',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  templateUrl: './feedback-comments.component.html',
  styleUrl: './feedback-comments.component.scss',
})
export class FeedbackCommentsComponent {
  /** Clarification comments ordered by creation time. */
  readonly comments = input<readonly FeedbackComment[]>([]);

  /** Whether the current user may add a new comment. */
  readonly canComment = input(false);

  /** Emits the trimmed comment body. */
  readonly addComment = output<string>();

  /** Comment draft. */
  readonly draft = signal('');

  /** Maximum comment length exposed to the template. */
  readonly maxLength = MAX_COMMENT_LENGTH;

  /** Whether the draft can be submitted. */
  readonly canSubmit = computed(() => {
    const body = this.draft().trim();
    return body.length > 0 && body.length <= MAX_COMMENT_LENGTH;
  });

  /** Formats a comment timestamp. */
  commentTime(iso: string): string {
    return relativeTime(iso);
  }

  /** Emits the draft and clears the field. */
  submit(): void {
    if (!this.canSubmit()) {
      return;
    }
    this.addComment.emit(this.draft().trim());
    this.draft.set('');
  }
}
