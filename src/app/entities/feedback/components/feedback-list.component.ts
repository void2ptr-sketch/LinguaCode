/**
 * Generic feedback list component.
 *
 * @remarks
 * Displays a list of feedbacks with status badges, severity, entity links,
 * and author replies. Used by `/home/feedback`, `/tools/feedback`,
 * `/admin/feedback`, and builder tabs.
 *
 * Generic — does not import `features/*` or specific entity modules.
 * Receives data through `FeedbackStore` singleton via DI.
 *
 * @example
 * ```html
 * <!-- In home-feedback-page -->
 * <app-feedback-list />
 *
 * <!-- In builder tab -->
 * <app-feedback-list [entityType]="'COURSE'" [entityId]="entityId()" />
 * ```
 */
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

import { FeedbackStore } from '../models/feedback.store';
import { buildRoute, getEntityLabel } from '../lib/entity-route.mapper';
import type { FeedbackStatus } from '../models/feedback.types';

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
  selector: 'app-feedback-list',
  imports: [MatButtonModule, MatCardModule, MatIconModule, MatProgressBarModule, RouterLink],
  templateUrl: './feedback-list.component.html',
  styleUrl: './feedback-list.component.scss',
})
export class FeedbackListComponent {
  private readonly store = inject(FeedbackStore);

  // ── Signal inputs ──

  /** Filter by entity type (for builder tabs). */
  readonly entityType = input<string | null>(null);

  /** Filter by entity ID (for builder tabs). */
  readonly entityId = input<string | null>(null);

  // ── Data from store ──

  readonly allFeedbacks = this.store.allFeedbacks;
  readonly loading = this.store.loading;

  // ── Derived ──

  /** Filtered feedbacks based on entityType + entityId inputs. */
  readonly feedbacks = computed(() => {
    const items = this.store.allFeedbacks();
    const type = this.entityType();
    const id = this.entityId();

    let filtered = items;
    if (type) filtered = filtered.filter((fb) => fb.entityType === type);
    if (id) filtered = filtered.filter((fb) => fb.entityId === id);

    // Sort: NEW first, then UNDER_REVIEW, RESOLVED, REJECTED; within same status by severity DESC
    return [...filtered].sort((a, b) => {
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

  // ── Helpers ──

  /** Status configuration. */
  readonly statusConfig = STATUS_CONFIG;

  /** Build entity route for navigation. */
  readonly buildEntityRoute = buildRoute;

  /** Get entity label. */
  readonly getEntityLabel = getEntityLabel;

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
