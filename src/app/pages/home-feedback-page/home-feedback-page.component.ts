/**
 * Home feedback page — user's feedback history.
 *
 * @remarks
 * Shows a list of the user's submitted feedbacks with status badges,
 * entity links, and author replies. Loaded from `GET /feedback/my`.
 *
 * Route: `/home/feedback` (child of `/home` tab shell)
 *
 * @example
 * ```html
 * <!-- In app.routes.ts (child of /home) -->
 * {
 *   path: 'feedback',
 *   loadComponent: () =>
 *     import('./home-feedback-page.component').then((m) => m.HomeFeedbackPageComponent),
 * }
 * ```
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { FeedbackStore } from '../../entities/feedback/models/feedback.store';
import { buildRoute, getEntityLabel } from '../../entities/feedback/lib/entity-route.mapper';
import type { FeedbackStatus } from '../../entities/feedback/models/feedback.types';

/** Status configuration for badge display. */
const STATUS_CONFIG: Record<
  FeedbackStatus,
  { icon: string; label: string; color: 'primary' | 'warn' | 'accent' }
> = {
  NEW: { icon: 'edit', label: 'Новый', color: 'primary' },
  UNDER_REVIEW: { icon: 'visibility', label: 'На рассмотрении', color: 'accent' },
  RESOLVED: { icon: 'check_circle', label: 'Разрешён', color: 'primary' },
  REJECTED: { icon: 'cancel', label: 'Отклонён', color: 'warn' },
};

/** Severity order for sorting (CRITICAL first). */
const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 1,
  HIGH: 2,
  MEDIUM: 3,
  LOW: 4,
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-home-feedback-page',
  imports: [
    KeyValuePipe,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressBarModule,
    RouterLink,
  ],
  templateUrl: './home-feedback-page.component.html',
  styleUrl: './home-feedback-page.component.scss',
})
export class HomeFeedbackPageComponent {
  private readonly store = inject(FeedbackStore);

  // ── Loading state ──

  readonly loading = this.store.loading;

  // ── User feedbacks (from store cache) ──

  readonly feedbacks = computed(() => {
    const items = this.store.myFeedbacks();
    // Sort: NEW first, then UNDER_REVIEW, RESOLVED, REJECTED; within same status by severity DESC
    return [...items].sort((a, b) => {
      const statusOrder: Record<string, number> = {
        NEW: 1,
        UNDER_REVIEW: 2,
        RESOLVED: 3,
        REJECTED: 4,
      };
      const sa = statusOrder[a.status] ?? 5;
      const sb = statusOrder[b.status] ?? 5;
      if (sa !== sb) return sa - sb;
      return (SEVERITY_ORDER[a.severity] ?? 5) - (SEVERITY_ORDER[b.severity] ?? 5);
    });
  });

  // ── Status counters ──

  readonly statusCounts = computed(() => {
    const items = this.feedbacks();
    const counts = { NEW: 0, UNDER_REVIEW: 0, RESOLVED: 0, REJECTED: 0 };
    for (const fb of items) {
      counts[fb.status] = (counts[fb.status] ?? 0) + 1;
    }
    return counts;
  });

  readonly totalCount = computed(() => this.feedbacks().length);

  // ── Helpers ──

  /** Status configuration. */
  readonly statusConfig = STATUS_CONFIG;

  /** Build entity route for navigation. */
  readonly buildEntityRoute = buildRoute;

  /** Format relative time (e.g. "2 дня назад"). */
  relativeTime = (iso: string): string => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'только что';
    if (mins < 60) return `${mins} мин назад`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} ч назад`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} ${days === 1 ? 'день' : days < 5 ? 'дня' : 'дней'} назад`;
    const months = Math.floor(days / 30);
    if (months < 12)
      return `${months} ${months === 1 ? 'месяц' : months < 5 ? 'месяца' : 'месяцев'} назад`;
    return `${Math.floor(months / 12)} ${Math.floor(months / 12) === 1 ? 'год' : 'лет'} назад`;
  };

  /** Label for entityType display. */
  readonly entityTypeLabel = getEntityLabel;

  constructor() {
    // Load user's feedbacks on page init
    void this.store.loadMyFeedbacks(0, 50);
  }

  /** Status badge color for MatBadge. */
  statusBadgeColor(status: FeedbackStatus): 'primary' | 'warn' | 'accent' {
    return this.statusConfig[status].color;
  }

  /** Whether status is "warn" colored. */
  statusWarn(status: FeedbackStatus): boolean {
    return this.statusConfig[status].color === 'warn';
  }

  /** Status badge icon. */
  statusBadgeIcon(status: FeedbackStatus): string {
    return this.statusConfig[status].icon;
  }

  /** Status badge label. */
  statusBadgeLabel(status: FeedbackStatus): string {
    return this.statusConfig[status].label;
  }
}
