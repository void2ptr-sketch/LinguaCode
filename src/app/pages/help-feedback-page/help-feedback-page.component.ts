/**
 * Role-based feedback page.
 *
 * @remarks
 * Renders a single list whose source depends on the current user's role:
 *
 * | Role | Title | Source |
 * |---|---|---|
 * | `ROLE_USER` | «Мои обращения» | `GET /feedback/my` |
 * | `ROLE_AUTHOR` | «Обращения по моему контенту» | `GET /feedback` (server scope) |
 * | `ROLE_ADMIN` | «Все обращения» | `GET /feedback` (server scope) |
 *
 * Filters, pagination and sorting are stored in `FeedbackStore` and mirrored
 * in the URL as CSV query parameters (`status=NEW,UNDER_REVIEW`). The store
 * always performs a server-side selection — nothing is filtered on the client.
 *
 * Route: `/help/feedback`
 */
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import type { PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, type ParamMap, Router } from '@angular/router';

import { AuthStore } from '../../entities/auth/services/auth.store';
import { RoleService } from '../../entities/auth/services/role.service';
import {
  FeedbackCardComponent,
  type FeedbackStatusChange,
} from '../../entities/feedback/components/feedback-card/feedback-card.component';
import {
  FeedbackFiltersComponent,
  type FeedbackFiltersValue,
} from '../../entities/feedback/components/feedback-filters/feedback-filters.component';
import { FeedbackFormDialogService } from '../../entities/feedback/components/feedback-form-dialog/feedback-form-dialog.service';
import {
  FEEDBACK_STATUS_CONFIG,
  FEEDBACK_STATUS_ORDER,
} from '../../entities/feedback/lib/feedback-status';
import { toFeedbackApiError } from '../../entities/feedback/models/feedback.errors';
import { FeedbackStore } from '../../entities/feedback/models/feedback.store';
import type {
  Feedback,
  FeedbackFilterState,
  FeedbackScope,
  FeedbackStatus,
} from '../../entities/feedback/models/feedback.types';
import { UiPaginationComponent } from '../../shared/utils/pagination/ui-pagination.component';

/** Default page size (mirrors `FeedbackStore`). */
const DEFAULT_PAGE_SIZE = 20;

/** Hard upper bound for a single page. */
const MAX_PAGE_SIZE = 100;

/** Page-size choices for the paginator. */
const PAGE_SIZE_OPTIONS: readonly number[] = [10, 20, 50, 100];

/** Sort expression treated as the server default (not written to the URL). */
const DEFAULT_SORT = 'createdAt,DESC';

/** Sort options exposed in the page header. */
const SORT_OPTIONS: readonly { value: string; label: string }[] = [
  { value: DEFAULT_SORT, label: 'Сначала новые' },
  { value: 'createdAt,ASC', label: 'Сначала старые' },
  { value: 'severity,DESC', label: 'По серьёзности' },
  { value: 'status,ASC', label: 'По статусу' },
];

/** Reads a CSV query parameter into an array. */
function parseCsv(value: string | null): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/** Reads a non-negative integer, falling back to a default. */
function parseNonNegativeInt(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/** Clamps a page size into the allowed range. */
function clampSize(value: number): number {
  return Math.min(MAX_PAGE_SIZE, Math.max(1, value));
}

/** Shallow array equality. */
function sameArray(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-help-feedback-page',
  imports: [
    FeedbackCardComponent,
    FeedbackFiltersComponent,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    UiPaginationComponent,
  ],
  templateUrl: './help-feedback-page.component.html',
  styleUrl: './help-feedback-page.component.scss',
})
export class HelpFeedbackPageComponent implements OnInit {
  private readonly store = inject(FeedbackStore);
  private readonly authStore = inject(AuthStore);
  private readonly roleService = inject(RoleService);
  private readonly feedbackFormDialog = inject(FeedbackFormDialogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  /** Whether the first `queryParamMap` emission has been applied. */
  private urlInitialized = false;

  // ── Role / scope ──

  /** Role-dependent list scope. */
  readonly scope = computed<FeedbackScope>(() => {
    if (this.roleService.isAdmin()) {
      return 'all';
    }
    if (this.roleService.isAuthor()) {
      return 'my-content';
    }
    return 'my';
  });

  /** Page title for the current role. */
  readonly title = computed(() => {
    switch (this.scope()) {
      case 'all':
        return 'Все обращения';
      case 'my-content':
        return 'Обращения по моему контенту';
      default:
        return 'Мои обращения';
    }
  });

  /** Page subtitle for the current role. */
  readonly subtitle = computed(() =>
    this.scope() === 'my'
      ? 'Расскажите о проблеме или предложите улучшение'
      : 'Разберите обращения и ответьте пользователям',
  );

  /** Empty-state text for the current role. */
  readonly emptyText = computed(() => {
    switch (this.scope()) {
      case 'all':
        return 'Обращений пока нет';
      case 'my-content':
        return 'Обращений по вашему контенту пока нет';
      default:
        return 'Вы ещё не отправляли обращения';
    }
  });

  /** Whether the current user may review (change status of) feedbacks. */
  readonly reviewable = computed(() => this.scope() !== 'my');

  /** Current user ID, used to prevent self-review. */
  readonly currentUserId = computed(() => this.authStore.user()?.id ?? null);

  // ── Store state ──

  readonly loading = this.store.loading;
  readonly error = this.store.error;
  readonly total = this.store.total;
  readonly page = this.store.page;
  readonly size = this.store.size;

  /** Feedbacks loaded for the active scope (server-side selection). */
  readonly feedbacks = computed(() => this.store.currentFeedbacks());

  /** Current filter selection projected into the filters component shape. */
  readonly filterValue = computed<FeedbackFiltersValue>(() => {
    const filters = this.store.filters();
    return {
      status: filters.status,
      severity: filters.severity,
      feedbackType: filters.feedbackType,
      entityType: filters.entityType,
    };
  });

  /** Sort value bound to the select (server default when unset). */
  readonly sortValue = computed(() => this.store.sort() ?? DEFAULT_SORT);

  /** Sort options for the template. */
  readonly sortOptions = SORT_OPTIONS;

  /** Page-size options for the paginator. */
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;

  /** Status counters for the current selection. */
  readonly statusRows = computed(() => {
    const counts = new Map<FeedbackStatus, number>();
    for (const status of FEEDBACK_STATUS_ORDER) {
      counts.set(status, 0);
    }
    for (const feedback of this.feedbacks()) {
      counts.set(feedback.status, (counts.get(feedback.status) ?? 0) + 1);
    }
    return FEEDBACK_STATUS_ORDER.map((status) => ({
      status,
      count: counts.get(status) ?? 0,
      ...FEEDBACK_STATUS_CONFIG[status],
    }));
  });

  constructor() {
    void this.store.loadReferences();

    // The scope follows the user's role. When roles arrive asynchronously
    // (for example after session restore), switch the store and reload.
    effect(() => {
      const scope = this.scope();
      if (this.store.scope() !== scope) {
        void this.store.setScope(scope);
      }
    });

    // Load clarification threads lazily for active feedbacks.
    effect(() => {
      const cache = this.store.commentsByFeedback();
      for (const feedback of this.feedbacks()) {
        if (this.isActive(feedback.status) && !cache.has(feedback.id)) {
          void this.store.loadCommentsFor(feedback.id);
        }
      }
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      void this.applyQueryParams(params);
    });
  }

  // ── Template actions ──

  /** Applies a new filter selection, reloads and mirrors it in the URL. */
  onFiltersChange(value: FeedbackFiltersValue): void {
    const entityId = this.store.filters().entityId;
    void this.#applyFilters({ ...value, entityId });
  }

  /** Applies a new sort expression. */
  onSortChange(value: string): void {
    void this.#applySort(value === DEFAULT_SORT ? null : value);
  }

  /** Applies paginator changes (page index and/or page size). */
  onPageChange(event: PageEvent): void {
    void this.#applyPage(event.pageIndex, event.pageSize);
  }

  /** Whether the current user may review a specific feedback. */
  canReview(feedback: Feedback): boolean {
    if (!this.reviewable() || !this.isActive(feedback.status)) {
      return false;
    }
    const currentUserId = this.currentUserId();
    // Separation of duties: an author cannot review their own feedback.
    return currentUserId === null || String(feedback.userId) !== String(currentUserId);
  }

  /** Whether the current user may comment on a specific feedback. */
  canComment(feedback: Feedback): boolean {
    if (!this.isActive(feedback.status)) {
      return false;
    }
    if (this.reviewable()) {
      return true;
    }
    const currentUserId = this.currentUserId();
    return currentUserId !== null && String(feedback.userId) === String(currentUserId);
  }

  /** Comments cached for a feedback. */
  commentsFor(feedback: Feedback) {
    return this.store.commentsFor(feedback.id);
  }

  /** Changes the feedback status with stale-version recovery, then reloads. */
  async onStatusChange(feedback: Feedback, change: FeedbackStatusChange): Promise<void> {
    try {
      await this.store.changeStatus(
        feedback.id,
        change.status,
        change.authorReply,
        feedback.version,
      );
      this.snackBar.open('Статус обновлён', 'OK', { duration: 3000 });
      await this.store.reload();
    } catch (error) {
      const typed = toFeedbackApiError(error);
      this.snackBar.open(
        typed?.message ?? this.store.error() ?? 'Не удалось обновить статус',
        'OK',
        { duration: 4000 },
      );
    }
  }

  /** Adds a clarification comment through the store. */
  async onAddComment(feedback: Feedback, body: string): Promise<void> {
    const created = await this.store.addCommentTo(feedback.id, body);
    if (!created) {
      this.snackBar.open(this.store.error() ?? 'Не удалось добавить уточнение', 'OK', {
        duration: 4000,
      });
    }
  }

  /** Whether a status is still open for review and comments. */
  private isActive(status: FeedbackStatus): boolean {
    return status === 'NEW' || status === 'UNDER_REVIEW';
  }

  /** Opens the feedback submission dialog. */
  async openFeedbackDialog(): Promise<void> {
    const result = await this.feedbackFormDialog.open();
    if (result?.submitted) {
      await this.store.reload();
    }
  }

  /** CSS colour for a status counter icon. */
  statusColor(color: 'primary' | 'warn' | 'accent'): string {
    return color === 'warn' ? 'var(--mat-sys-error)' : 'var(--mat-sys-primary)';
  }

  // ── URL synchronization ──

  /**
   * Applies the URL state to the store.
   *
   * @remarks
   * The URL is the single source of truth for filters/page/size/sort, so a
   * browser back/forward navigation restores the previous selection. The
   * first emission always triggers a load; later emissions only reload when
   * something actually changed.
   */
  private async applyQueryParams(params: ParamMap): Promise<void> {
    const current = this.store.filters();
    const next: FeedbackFilterState = {
      status: parseCsv(params.get('status')) as FeedbackFilterState['status'],
      severity: parseCsv(params.get('severity')) as FeedbackFilterState['severity'],
      feedbackType: parseCsv(params.get('feedbackType')) as FeedbackFilterState['feedbackType'],
      entityType: parseCsv(params.get('entityType')),
      entityId: parseCsv(params.get('entityId')),
    };
    const page = parseNonNegativeInt(params.get('page'), 0);
    const size = clampSize(parseNonNegativeInt(params.get('size'), DEFAULT_PAGE_SIZE));
    const sort = params.get('sort') || null;

    const changed =
      !sameArray(next.status, current.status) ||
      !sameArray(next.severity, current.severity) ||
      !sameArray(next.feedbackType, current.feedbackType) ||
      !sameArray(next.entityType, current.entityType) ||
      !sameArray(next.entityId, current.entityId) ||
      page !== this.store.page() ||
      size !== this.store.size() ||
      sort !== this.store.sort();

    await this.store.setScope(this.scope(), { reload: false });
    await this.store.setFilters(next, { reload: false });
    await this.store.setSize(size, { reload: false });
    await this.store.setSort(sort, { reload: false });
    await this.store.setPage(page, { reload: false });

    if (!this.urlInitialized || changed) {
      this.urlInitialized = true;
      await this.store.reload();
    }
  }

  /** Writes the current store state to the URL (empty values removed). */
  private syncUrl(): void {
    const filters = this.store.filters();
    const page = this.store.page();
    const size = this.store.size();
    const sort = this.store.sort();

    const queryParams: Record<string, string | null> = {
      status: filters.status.length ? filters.status.join(',') : null,
      severity: filters.severity.length ? filters.severity.join(',') : null,
      feedbackType: filters.feedbackType.length ? filters.feedbackType.join(',') : null,
      entityType: filters.entityType.length ? filters.entityType.join(',') : null,
      entityId: filters.entityId.length ? filters.entityId.join(',') : null,
      page: page > 0 ? String(page) : null,
      size: size !== DEFAULT_PAGE_SIZE ? String(size) : null,
      sort: sort ?? null,
    };

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  /** Applies filters, reloads and updates the URL. */
  async #applyFilters(filters: FeedbackFilterState): Promise<void> {
    await this.store.setFilters(filters, { reload: false });
    await this.store.reload();
    this.syncUrl();
  }

  /** Applies a sort expression, reloads and updates the URL. */
  async #applySort(sort: string | null): Promise<void> {
    await this.store.setSort(sort, { reload: false });
    await this.store.reload();
    this.syncUrl();
  }

  /** Applies page/size, reloads and updates the URL. */
  async #applyPage(page: number, size: number): Promise<void> {
    await this.store.setSize(size, { reload: false });
    await this.store.setPage(page, { reload: false });
    await this.store.reload();
    this.syncUrl();
  }
}
