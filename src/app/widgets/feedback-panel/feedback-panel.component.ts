/**
 * Feedback panel — filters + list for author/admin pages.
 *
 * @remarks
 * Reusable panel for `/tools/feedback` (author) and `/admin/feedback` (admin).
 * Displays a list of feedbacks with filters (status, severity, entityType).
 *
 * - `/tools/feedback` → `canMatch: [authorGuard]` — author sees own content
 * - `/admin/feedback` → `canMatch: [adminGuard]` — admin sees all
 *
 * Store is a singleton (`providedIn: 'root'`) without role state.
 * Filtering by `contentAuthorId` happens on the server via JWT.
 *
 * @example
 * ```html
 * <!-- In app.routes.ts -->
 * {
 *   path: 'tools/feedback',
 *   loadComponent: () =>
 *     import('./feedback-panel.component').then((m) => m.FeedbackPanelComponent),
 *   canMatch: [authorGuard],
 * }
 * ```
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AuthStore } from '../../entities/auth/services/auth.store';
import { RoleService } from '../../entities/auth/services/role.service';
import { FeedbackStore } from '../../entities/feedback/models/feedback.store';
import {
  FeedbackListComponent,
  type FeedbackListStatusChange,
} from '../../entities/feedback/components/feedback-list.component';
import type {
  FeedbackSeverity,
  FeedbackStatus,
  FeedbackType,
} from '../../entities/feedback/models/feedback.types';

/** Default page size for paginated feedback list. */
const DEFAULT_PAGE_SIZE = 20;

/** Status options for filter dropdown. */
const STATUS_OPTIONS: { value: FeedbackStatus | ''; label: string }[] = [
  { value: '', label: 'Все статусы' },
  { value: 'NEW', label: 'Новый' },
  { value: 'UNDER_REVIEW', label: 'На рассмотрении' },
  { value: 'RESOLVED', label: 'Разрешён' },
  { value: 'REJECTED', label: 'Отклонён' },
];

/** Severity options for filter dropdown. */
const SEVERITY_OPTIONS: { value: FeedbackSeverity | ''; label: string }[] = [
  { value: '', label: 'Вся серьёзность' },
  { value: 'CRITICAL', label: 'Критический' },
  { value: 'HIGH', label: 'Высокий' },
  { value: 'MEDIUM', label: 'Средний' },
  { value: 'LOW', label: 'Низкий' },
];

/** Entity type options for filter dropdown. */
const ENTITY_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Все типы' },
  { value: 'CARD', label: 'Карточка' },
  { value: 'SCENARIO', label: 'Сценарий' },
  { value: 'LESSON', label: 'Урок' },
  { value: 'COURSE', label: 'Курс' },
  { value: 'PROGRAM', label: 'Программа' },
  { value: 'APP', label: 'Приложение' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-feedback-panel',
  imports: [
    FeedbackListComponent,
    KeyValuePipe,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
  ],
  templateUrl: './feedback-panel.component.html',
  styleUrl: './feedback-panel.component.scss',
})
export class FeedbackPanelComponent {
  private readonly store = inject(FeedbackStore);
  private readonly authStore = inject(AuthStore);
  private readonly roleService = inject(RoleService);
  private readonly snackBar = inject(MatSnackBar);

  // ── Review permissions ──

  /** Current user ID, used to prevent self-review. */
  readonly currentUserId = computed(() => this.authStore.user()?.id ?? null);

  /** Whether the current user may review feedbacks (author or admin). */
  readonly reviewable = computed(() => this.roleService.isAdmin() || this.roleService.isAuthor());

  // ── Filter signals ──

  readonly filterStatus = signal<FeedbackStatus | ''>('');
  readonly filterSeverity = signal<FeedbackSeverity | ''>('');
  readonly filterEntityType = signal<string>('');
  readonly currentPage = signal(0);

  // ── Reference data ──

  readonly statuses: Signal<readonly FeedbackStatus[]> = this.store.statuses;
  readonly severities: Signal<readonly FeedbackSeverity[]> = this.store.severities;
  readonly types: Signal<readonly FeedbackType[]> = this.store.types;

  // ── Loading state ──

  readonly loading = this.store.loading;

  // ── Derived ──

  /** Status counts for badge display. */
  readonly statusCounts = computed(() => {
    const items = this.store.allFeedbacks();
    const counts = { NEW: 0, UNDER_REVIEW: 0, RESOLVED: 0, REJECTED: 0 };
    for (const fb of items) {
      counts[fb.status] = (counts[fb.status] ?? 0) + 1;
    }
    return counts;
  });

  readonly totalCount = computed(() => this.store.allFeedbacksTotalSignal());

  // ── Options for templates ──

  readonly statusOptions = STATUS_OPTIONS;
  readonly severityOptions = SEVERITY_OPTIONS;
  readonly entityTypeOptions = ENTITY_TYPE_OPTIONS;

  constructor() {
    // Load reference data if not already loaded
    void this.store.loadReferences();
    // Load feedbacks with initial filters
    this.loadFeedbacks();
  }

  /** Loads feedbacks with current filters. */
  private loadFeedbacks(): void {
    const params: {
      pageable: { page: number; size: number };
      status?: FeedbackStatus;
      severity?: FeedbackSeverity;
      entityType?: string;
    } = {
      pageable: { page: this.currentPage(), size: DEFAULT_PAGE_SIZE },
    };

    const status = this.filterStatus();
    if (status) params.status = status;

    const severity = this.filterSeverity();
    if (severity) params.severity = severity;

    const entityType = this.filterEntityType();
    if (entityType) params.entityType = entityType;

    void this.store.loadAllFeedbacks(params);
  }

  /** Resets all filters. */
  resetFilters(): void {
    this.filterStatus.set('');
    this.filterSeverity.set('');
    this.filterEntityType.set('');
    this.currentPage.set(0);
  }

  /** Applies a status change and refreshes the panel. */
  async onStatusChange(change: FeedbackListStatusChange): Promise<void> {
    const updated = await this.store.updateStatus(
      change.feedbackId,
      change.status,
      change.authorReply,
      change.version,
    );

    if (updated) {
      this.snackBar.open('Статус обновлён', 'OK', { duration: 3000 });
      this.loadFeedbacks();
      return;
    }

    this.snackBar.open(this.store.error() ?? 'Не удалось обновить статус', 'OK', {
      duration: 4000,
    });
  }

  /** Status badge color for MatBadge. */
  statusBadgeColor(status: FeedbackStatus): 'primary' | 'warn' | 'accent' {
    const config: Record<FeedbackStatus, 'primary' | 'warn' | 'accent'> = {
      NEW: 'primary',
      UNDER_REVIEW: 'accent',
      RESOLVED: 'primary',
      REJECTED: 'warn',
    };
    return config[status];
  }

  /** Whether status is "warn" colored. */
  statusWarn(status: FeedbackStatus): boolean {
    return this.statusBadgeColor(status) === 'warn';
  }

  /** Status badge icon. */
  statusBadgeIcon(status: FeedbackStatus): string {
    const icons: Record<FeedbackStatus, string> = {
      NEW: 'edit',
      UNDER_REVIEW: 'visibility',
      RESOLVED: 'check_circle',
      REJECTED: 'cancel',
    };
    return icons[status];
  }
}
