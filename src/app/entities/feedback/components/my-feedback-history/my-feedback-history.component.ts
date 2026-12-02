/**
 * User feedback history.
 *
 * @remarks
 * Shows the current user's feedbacks (`GET /feedback/my`) with a status bar,
 * loading/error/empty states and a reusable `FeedbackCardComponent`.
 *
 * Used by `/help/feedback` (submission form + history).
 */
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { FeedbackCardComponent } from '../feedback-card/feedback-card.component';
import { FeedbackStore } from '../../models/feedback.store';
import {
  FEEDBACK_STATUS_CONFIG,
  FEEDBACK_STATUS_ORDER,
  sortFeedbacks,
} from '../../lib/feedback-status';
import type { FeedbackStatus } from '../../models/feedback.types';

/** Maximum number of feedbacks loaded for the history. */
const DEFAULT_PAGE_SIZE = 50;

/** A single row in the status bar. */
type StatusRow = {
  status: FeedbackStatus;
  count: number;
  icon: string;
  label: string;
  color: 'primary' | 'warn' | 'accent';
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-my-feedback-history',
  imports: [
    FeedbackCardComponent,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressBarModule,
    RouterLink,
  ],
  templateUrl: './my-feedback-history.component.html',
  styleUrl: './my-feedback-history.component.scss',
})
export class MyFeedbackHistoryComponent implements OnInit {
  private readonly store = inject(FeedbackStore);

  /** Number of feedbacks to request. */
  readonly pageSize = input<number>(DEFAULT_PAGE_SIZE);

  /** Whether statuses with a zero count are shown. */
  readonly showZeroCounts = input<boolean>(true);

  /** Optional hint shown in the empty state. */
  readonly emptyHint = input<string | null>(null);

  /** Optional route for the empty-state action. */
  readonly emptyActionRoute = input<string | null>(null);

  /** Optional label for the empty-state action. */
  readonly emptyActionLabel = input<string | null>(null);

  // ── Store state ──

  readonly loading = this.store.loading;
  readonly error = this.store.error;

  // ── Derived ──

  /** User feedbacks sorted for display. */
  readonly feedbacks = computed(() => sortFeedbacks(this.store.myFeedbacks()));

  /** Total number of feedbacks. */
  readonly totalCount = computed(() => this.feedbacks().length);

  /** Status bar rows (NEW, UNDER_REVIEW, RESOLVED, REJECTED). */
  readonly statusRows = computed<StatusRow[]>(() => {
    const counts = new Map<FeedbackStatus, number>();
    for (const status of FEEDBACK_STATUS_ORDER) {
      counts.set(status, 0);
    }
    for (const fb of this.feedbacks()) {
      counts.set(fb.status, (counts.get(fb.status) ?? 0) + 1);
    }

    const rows = FEEDBACK_STATUS_ORDER.map((status) => {
      const meta = FEEDBACK_STATUS_CONFIG[status];
      return {
        status,
        count: counts.get(status) ?? 0,
        icon: meta.icon,
        label: meta.label,
        color: meta.color,
      };
    });

    return this.showZeroCounts() ? rows : rows.filter((row) => row.count > 0);
  });

  ngOnInit(): void {
    void this.store.loadMyFeedbacks(0, this.pageSize());
  }

  /** CSS colour for a status bar icon. */
  statusColor(color: 'primary' | 'warn' | 'accent'): string {
    return color === 'warn' ? 'var(--mat-sys-error)' : 'var(--mat-sys-primary)';
  }
}
