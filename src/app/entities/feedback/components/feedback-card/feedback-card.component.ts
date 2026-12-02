/**
 * Presentational feedback card.
 *
 * @remarks
 * Renders a single feedback entry: status, entity link, type/severity badges,
 * description, author reply and dates. Has no dependency on `FeedbackStore`,
 * so it can be reused by the user history, the author/admin list and any
 * builder tab.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { buildRoute, getEntityLabel } from '../../lib/entity-route.mapper';
import { FEEDBACK_STATUS_CONFIG, relativeTime } from '../../lib/feedback-status';
import type { Feedback } from '../../models/feedback.types';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-feedback-card',
  imports: [MatCardModule, MatIconModule, RouterLink],
  templateUrl: './feedback-card.component.html',
  styleUrl: './feedback-card.component.scss',
})
export class FeedbackCardComponent {
  /** Feedback entry to render. */
  readonly feedback = input.required<Feedback>();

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
}
