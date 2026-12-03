/**
 * Presentational feedback card.
 *
 * @remarks
 * Renders a single feedback entry: status, entity link, type/severity badges,
 * description, author reply and dates. Has no dependency on `FeedbackStore`,
 * so it can be reused by the user history, the author/admin list and any
 * builder tab.
 */
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';

import { buildRoute, getEntityLabel } from '../../lib/entity-route.mapper';
import { FEEDBACK_STATUS_CONFIG, relativeTime } from '../../lib/feedback-status';
import type { Feedback, FeedbackStatus } from '../../models/feedback.types';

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

  /** Emits a status change request to the parent list/panel. */
  readonly statusChange = output<FeedbackStatusChange>();

  /** Whether the rejection reason form is open. */
  readonly rejecting = signal(false);

  /** Rejection reason draft. */
  readonly rejectReply = signal('');

  /** Review actions available for the current status. */
  readonly reviewActions = computed<ReviewAction[]>(() => {
    if (!this.canReview()) {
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
        ];
      default:
        return [];
    }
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

  /** Requests a non-destructive status change. */
  requestStatus(status: FeedbackStatus): void {
    if (status === 'REJECTED') {
      this.rejecting.set(true);
      return;
    }
    this.statusChange.emit({ status });
  }

  /** Confirms rejection with a required reason. */
  confirmReject(): void {
    const authorReply = this.rejectReply().trim();
    if (!authorReply) {
      return;
    }
    this.statusChange.emit({ status: 'REJECTED', authorReply });
    this.cancelReject();
  }

  /** Closes the rejection reason form. */
  cancelReject(): void {
    this.rejecting.set(false);
    this.rejectReply.set('');
  }
}
