/**
 * Presentational feedback card.
 *
 * @remarks
 * Renders a single feedback entry: status, entity link, type/severity badges,
 * description, author reply and dates. For reviewers it also renders an inline
 * review block (status actions + optional reply) and the clarification thread.
 * Has no dependency on `FeedbackStore`, so it can be reused by the user
 * history, the author/admin list and any builder tab.
 */
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';

import { FeedbackCommentsComponent } from '../feedback-comments/feedback-comments.component';
import { buildRoute, getEntityLabel } from '../../lib/entity-route.mapper';
import { FEEDBACK_STATUS_CONFIG, relativeTime } from '../../lib/feedback-status';
import type { Feedback, FeedbackComment, FeedbackStatus } from '../../models/feedback.types';

/** Maximum author-reply length accepted by the backend. */
const MAX_REPLY_LENGTH = 1000;

/** A review action available to the content author / admin. */
type ReviewAction = {
  status: FeedbackStatus;
  label: string;
  icon: string;
};

/** Payload emitted when a reviewer changes the feedback status. */
export type FeedbackStatusChange = {
  status: FeedbackStatus;
  authorReply?: string;
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-feedback-card',
  imports: [
    FeedbackCommentsComponent,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    RouterLink,
  ],
  templateUrl: './feedback-card.component.html',
  styleUrl: './feedback-card.component.scss',
})
export class FeedbackCardComponent {
  /** Feedback entry to render. */
  readonly feedback = input.required<Feedback>();

  /** Whether the current user may review (change status of) this feedback. */
  readonly canReview = input(false);

  /** Clarification comments for this feedback. */
  readonly comments = input<readonly FeedbackComment[]>([]);

  /** Whether the current user may add a clarification comment. */
  readonly canComment = input(false);

  /** Emits a status change request to the parent list/panel. */
  readonly statusChange = output<FeedbackStatusChange>();

  /** Emits a new clarification comment body. */
  readonly addComment = output<string>();

  /** Whether the inline review form is open. */
  readonly reviewing = signal(false);

  /** Status targeted by the open review form. */
  readonly reviewTarget = signal<FeedbackStatus | null>(null);

  /** Author reply draft. */
  readonly reviewReply = signal('');

  /** Maximum reply length exposed to the template. */
  readonly maxReplyLength = MAX_REPLY_LENGTH;

  /** Whether the feedback is still open for review and comments. */
  readonly isActive = computed(() => {
    const status = this.feedback().status;
    return status === 'NEW' || status === 'UNDER_REVIEW';
  });

  /** Whether the clarification form should be shown. */
  readonly canCommentNow = computed(() => this.canComment() && this.isActive());

  /** Whether the clarification thread should be rendered at all. */
  readonly showComments = computed(() => this.comments().length > 0 || this.canCommentNow());

  /** Review actions available for the current status. */
  readonly reviewActions = computed<ReviewAction[]>(() => {
    if (!this.canReview() || !this.isActive()) {
      return [];
    }
    switch (this.feedback().status) {
      case 'NEW':
        return [
          { status: 'UNDER_REVIEW', label: 'Взять в работу', icon: 'visibility' },
          { status: 'RESOLVED', label: 'Решить', icon: 'check_circle' },
          { status: 'REJECTED', label: 'Отклонить', icon: 'cancel' },
        ];
      case 'UNDER_REVIEW':
        return [
          { status: 'RESOLVED', label: 'Решить', icon: 'check_circle' },
          { status: 'REJECTED', label: 'Отклонить', icon: 'cancel' },
          { status: 'NEW', label: 'Нужны уточнения', icon: 'help_outline' },
        ];
      default:
        return [];
    }
  });

  /** Whether the reply is mandatory for the selected transition. */
  readonly replyRequired = computed(() => this.reviewTarget() === 'REJECTED');

  /** Placeholder for the reply textarea. */
  readonly replyPlaceholder = computed(() => {
    switch (this.reviewTarget()) {
      case 'NEW':
        return 'Что нужно уточнить?';
      case 'REJECTED':
        return 'Причина отклонения (обязательно)';
      default:
        return 'Ответ (необязательно)';
    }
  });

  /** Label of the selected transition. */
  readonly reviewLabel = computed(() => {
    const target = this.reviewTarget();
    const action = this.reviewActions().find((item) => item.status === target);
    return action?.label ?? 'Сохранить';
  });

  /** Whether the review draft can be submitted. */
  readonly canSubmitReview = computed(() => {
    if (this.reviewTarget() === null) {
      return false;
    }
    return !this.replyRequired() || this.reviewReply().trim().length > 0;
  });

  /** Status display metadata. */
  readonly status = computed(() => FEEDBACK_STATUS_CONFIG[this.feedback().status]);

  /** CSS colour for the status icon. */
  readonly statusColor = computed(() =>
    this.status().color === 'warn' ? 'var(--mat-sys-error)' : 'var(--mat-sys-primary)',
  );

  /** Whether the feedback is app-level (no entity link). */
  readonly isAppLevel = computed(() => {
    const fb = this.feedback();
    return fb.entityType === 'APP' || !fb.entityId;
  });

  /** Target route for the related entity. */
  readonly entityRoute = computed(() => {
    const fb = this.feedback();
    return buildRoute(fb.entityType, fb.entityId);
  });

  /** Human-readable entity type label. */
  readonly entityLabel = computed(() => getEntityLabel(this.feedback().entityType));

  /** Relative creation time. */
  readonly createdAtText = computed(() => relativeTime(this.feedback().createdAt));

  /** Relative resolution time, if resolved. */
  readonly resolvedAtText = computed(() => {
    const resolvedAt = this.feedback().resolvedAt;
    return resolvedAt ? relativeTime(resolvedAt) : null;
  });

  /** Opens the inline review form for a status transition. */
  requestStatus(status: FeedbackStatus): void {
    this.reviewTarget.set(status);
    this.reviewReply.set('');
    this.reviewing.set(true);
  }

  /** Emits the selected transition with the optional reply. */
  confirmReview(): void {
    const target = this.reviewTarget();
    if (target === null || !this.canSubmitReview()) {
      return;
    }
    const authorReply = this.reviewReply().trim();
    this.statusChange.emit({
      status: target,
      ...(authorReply ? { authorReply } : {}),
    });
    this.cancelReview();
  }

  /** Closes the inline review form and drops the draft. */
  cancelReview(): void {
    this.reviewing.set(false);
    this.reviewTarget.set(null);
    this.reviewReply.set('');
  }

  /** Bubbles a clarification comment to the parent. */
  onAddComment(body: string): void {
    this.addComment.emit(body);
  }
}
