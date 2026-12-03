import { Injectable, computed, inject, signal } from '@angular/core';

import { getApiErrorMessage } from '../../../shared/api/api-error.utils';
import { FeedbackApiService } from '../api/feedback.service';
import { toFeedbackApiError, toFeedbackConflictError } from './feedback.errors';
import {
  type Feedback,
  type FeedbackActiveParams,
  type FeedbackComment,
  type FeedbackCreateRequest,
  type FeedbackFilterState,
  type FeedbackListParams,
  type FeedbackMyFeedbacksParams,
  type FeedbackScope,
  type FeedbackSeverity,
  type FeedbackStatus,
  type FeedbackType,
  type FeedbackUpdateRequest,
} from './feedback.types';

/** Maximum number of recent feedbacks to cache for deduplication. */
const MAX_RECENT_FEEDBACKS = 50;

/** Default page size for the role-based feedback page. */
const DEFAULT_PAGE_SIZE = 20;

/** Hard upper bound for a single page (matches the backend contract). */
const MAX_PAGE_SIZE = 100;

/** Creates an empty filter selection. */
function createEmptyFilters(): FeedbackFilterState {
  return {
    status: [],
    severity: [],
    feedbackType: [],
    entityType: [],
    entityId: [],
  };
}

/**
 * Signal-based store for the Feedback feature.
 *
 * @remarks
 * Singleton (`providedIn: 'root'`). Manages reference data (types, statuses,
 * severities), user feedback list, and deduplication cache.
 *
 * All API calls go through `FeedbackApiService` which wraps the Orval-generated
 * client. Mock interceptor handles requests in development.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackStore {
  private readonly api = inject(FeedbackApiService);

  // ── Reference data ──

  private readonly typesState = signal<readonly FeedbackType[]>([]);
  private readonly statusesState = signal<readonly FeedbackStatus[]>([]);
  private readonly severitiesState = signal<readonly FeedbackSeverity[]>([]);

  private readonly referencesLoadedState = signal(false);

  /** In-flight reference load, used to deduplicate concurrent callers. */
  private referencesPromise: Promise<void> | null = null;

  readonly types = this.typesState.asReadonly();
  readonly statuses = this.statusesState.asReadonly();
  readonly severities = this.severitiesState.asReadonly();

  /** Whether reference data has been loaded successfully. */
  readonly referencesLoaded = this.referencesLoadedState.asReadonly();

  // ── User feedbacks (cached for deduplication) ──

  private readonly myFeedbacksState = signal<readonly Feedback[]>([]);
  readonly myFeedbacks = this.myFeedbacksState.asReadonly();

  // ── Loading / error state ──

  private readonly loadingState = signal(false);
  readonly loading = this.loadingState.asReadonly();

  private readonly errorState = signal<string | null>(null);
  readonly error = this.errorState.asReadonly();

  // ── Derived ──

  /** Feedbacks for a specific entity (entityType + entityId). */
  readonly myFeedbackForEntity = computed(() => {
    return (entityType: string, entityId: string | null) =>
      this.myFeedbacks().filter((fb) => fb.entityType === entityType && fb.entityId === entityId);
  });

  // ── Pending count (server-scoped by role) ──

  private readonly pendingCountState = signal(0);

  /** Count of NEW + UNDER_REVIEW feedbacks in the current user's scope. */
  readonly pendingCount = this.pendingCountState.asReadonly();

  // ── Role-based list state (filters / pagination / sorting) ──

  private readonly scopeState = signal<FeedbackScope>('my');
  private readonly filtersState = signal<FeedbackFilterState>(createEmptyFilters());
  private readonly pageState = signal(0);
  private readonly sizeState = signal(DEFAULT_PAGE_SIZE);
  private readonly sortState = signal<string | null>(null);

  /** Role-dependent list source: `my`, `my-content` or `all`. */
  readonly scope = this.scopeState.asReadonly();

  /** Current filter selection (arrays). */
  readonly filters = this.filtersState.asReadonly();

  /** Current zero-based page index. */
  readonly page = this.pageState.asReadonly();

  /** Current page size (1..100). */
  readonly size = this.sizeState.asReadonly();

  /** Current sort expression (`property,direction`), or `null` for server default. */
  readonly sort = this.sortState.asReadonly();

  // ── All feedbacks (for author/admin panel) ──

  private readonly allFeedbacksState = signal<readonly Feedback[]>([]);
  readonly allFeedbacks = this.allFeedbacksState.asReadonly();

  private readonly allFeedbacksTotal = signal(0);
  readonly allFeedbacksTotalSignal = this.allFeedbacksTotal.asReadonly();

  // ── Totals / current selection ──

  private readonly myFeedbacksTotalState = signal(0);
  readonly myFeedbacksTotal = this.myFeedbacksTotalState.asReadonly();

  /** Total items for the active scope. */
  readonly total = computed(() =>
    this.scopeState() === 'my' ? this.myFeedbacksTotalState() : this.allFeedbacksTotal(),
  );

  /** Items loaded for the active scope. */
  readonly currentFeedbacks = computed(() =>
    this.scopeState() === 'my' ? this.myFeedbacks() : this.allFeedbacks(),
  );

  // ── Actions ──

  /**
   * Loads all reference data (types, statuses, severities).
   *
   * @remarks
   * Idempotent: repeated calls are no-ops once the data has been loaded, and
   * concurrent calls share a single HTTP request. On failure the loaded flag
   * stays `false`, so a later call (for example after the user logs in and an
   * access token becomes available) retries the request.
   *
   * Called at app startup and again when the feedback pages/widgets open, so
   * that references which failed during bootstrap (e.g. `401` for an
   * unauthenticated session) are retried once the user is authenticated.
   */
  async loadReferences(): Promise<void> {
    if (this.referencesLoadedState()) {
      return;
    }

    if (!this.referencesPromise) {
      this.referencesPromise = this.#fetchReferences().finally(() => {
        this.referencesPromise = null;
      });
    }

    return this.referencesPromise;
  }

  /** Performs the actual reference-data request. */
  async #fetchReferences(): Promise<void> {
    try {
      const [types, statuses, severities] = await Promise.all([
        this.api.listTypes().then((res) => res.map((opt) => opt.code as FeedbackType)),
        this.api.listStatuses().then((res) => res.map((opt) => opt.code as FeedbackStatus)),
        this.api.listSeverities().then((res) => res.map((opt) => opt.code as FeedbackSeverity)),
      ]);

      this.typesState.set(types);
      this.statusesState.set(statuses);
      this.severitiesState.set(severities);
      this.referencesLoadedState.set(true);
    } catch {
      // Reference data is not critical — fail silently, UI will use defaults.
      // `referencesLoaded` remains `false` so the next call can retry.
    }
  }

  /**
   * Loads the current user's feedbacks.
   *
   * @remarks
   * Fetches a page of feedbacks and caches them. Used by the feedback widget
   * for deduplication and by the user history page. Filters are optional so
   * existing `loadMyFeedbacks(page, size)` callers keep working.
   *
   * Invalidate on navigation away from learning pages.
   */
  async loadMyFeedbacks(
    page = 0,
    pageSize = MAX_RECENT_FEEDBACKS,
    filters: Omit<FeedbackMyFeedbacksParams, 'pageable'> = {},
  ): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const response = await this.api.myFeedbacks({
        pageable: { page, size: pageSize },
        ...filters,
      });
      const feedbacks = (response.data ?? []).map((fb) => ({
        ...fb,
        entityId: fb.entityId !== undefined && fb.entityId !== null ? String(fb.entityId) : null,
      })) as Feedback[];
      this.myFeedbacksState.set(feedbacks);
      this.myFeedbacksTotalState.set(response.total ?? feedbacks.length);
    } catch {
      this.errorState.set('Не удалось загрузить отзывы');
    } finally {
      this.loadingState.set(false);
    }
  }

  /**
   * Creates a new feedback entry.
   *
   * @param request - The feedback creation request.
   * @returns The created feedback, or `null` on non-conflict failure.
   * @throws {FeedbackConflictError} When the user already has an active
   * feedback for the target (`409`). The error carries `existingFeedbackId`
   * and the machine-readable `code`.
   */
  async createFeedback(request: FeedbackCreateRequest): Promise<Feedback | null> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const created = await this.api.create(request);

      // Refresh the cache to include the new feedback
      await this.loadMyFeedbacks(0, MAX_RECENT_FEEDBACKS);

      return created;
    } catch (error) {
      const conflict = toFeedbackConflictError(error);
      if (conflict) {
        this.errorState.set(conflict.message);
        throw conflict;
      }
      this.errorState.set('Не удалось отправить отзыв');
      return null;
    } finally {
      this.loadingState.set(false);
    }
  }

  /**
   * Loads a single feedback by ID.
   *
   * @param id - The feedback ID.
   * @returns The feedback, or `null` on failure.
   */
  async getById(id: number): Promise<Feedback | null> {
    try {
      return await this.api.getById(id);
    } catch {
      return null;
    }
  }

  /**
   * Loads the current user's active feedback for a target.
   *
   * @param params - Entity type and optional entity ID / feedback type.
   * @returns The active feedback, or `null` when absent or on failure.
   */
  async getActiveFeedback(params: FeedbackActiveParams): Promise<Feedback | null> {
    try {
      return await this.api.getActive(params);
    } catch {
      // The active lookup is an optimisation for the widget; a failure should
      // fall back to the normal "create" flow instead of blocking the UI.
      return null;
    }
  }

  /**
   * Updates feedback content (author, `NEW` status only).
   *
   * @param id - The feedback ID.
   * @param request - Partial content update.
   * @returns The updated feedback.
   * @throws {FeedbackConflictError} On `409` (stale version, non-editable
   * status, invalid transition). The error carries the machine-readable
   * `code` so the UI can recover (retry with a fresh `version`, switch to the
   * clarification mode, etc.).
   */
  async updateFeedback(id: number, request: FeedbackUpdateRequest): Promise<Feedback> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const updated = await this.api.update(id, request);
      await this.loadMyFeedbacks(0, MAX_RECENT_FEEDBACKS);
      return updated;
    } catch (error) {
      const conflict = toFeedbackConflictError(error);
      if (conflict) {
        this.errorState.set(conflict.message);
        throw conflict;
      }
      this.errorState.set(getApiErrorMessage(error, 'Не удалось обновить отзыв'));
      throw error;
    } finally {
      this.loadingState.set(false);
    }
  }

  /**
   * Adds a clarification comment to an active feedback.
   *
   * @param feedbackId - The feedback ID.
   * @param body - Comment text.
   * @returns The created comment, or `null` on failure.
   */
  async addComment(feedbackId: number, body: string): Promise<FeedbackComment | null> {
    this.errorState.set(null);

    try {
      return await this.api.addComment(feedbackId, body);
    } catch (error) {
      this.errorState.set(getApiErrorMessage(error, 'Не удалось добавить уточнение'));
      return null;
    }
  }

  /**
   * Loads clarifications of a feedback ordered by creation time.
   *
   * @param feedbackId - The feedback ID.
   * @returns The comments, or an empty list on failure.
   */
  async loadComments(feedbackId: number): Promise<readonly FeedbackComment[]> {
    try {
      return await this.api.listComments(feedbackId);
    } catch {
      return [];
    }
  }

  // ── Comments cache (per feedback) ──

  private readonly commentsByFeedbackState = signal<
    ReadonlyMap<number, readonly FeedbackComment[]>
  >(new Map());

  /** Cached clarification threads keyed by feedback ID. */
  readonly commentsByFeedback = this.commentsByFeedbackState.asReadonly();

  /** Cached comments of a feedback (empty when not loaded yet). */
  commentsFor(feedbackId: number): readonly FeedbackComment[] {
    return this.commentsByFeedbackState().get(feedbackId) ?? [];
  }

  /** Whether the clarification thread of a feedback has been loaded. */
  isCommentsLoaded(feedbackId: number): boolean {
    return this.commentsByFeedbackState().has(feedbackId);
  }

  /**
   * Loads and caches the clarification thread of a feedback.
   *
   * @remarks
   * Failures are stored as an empty thread so the UI does not retry in a loop;
   * the error message is surfaced through `errorState` only for explicit adds.
   *
   * @param feedbackId - The feedback ID.
   * @returns The loaded comments (empty on failure).
   */
  async loadCommentsFor(feedbackId: number): Promise<readonly FeedbackComment[]> {
    try {
      const comments = await this.api.listComments(feedbackId);
      this.#setComments(feedbackId, comments);
      return comments;
    } catch {
      this.#setComments(feedbackId, []);
      return [];
    }
  }

  /**
   * Adds a clarification comment and updates the cached thread.
   *
   * @param feedbackId - The feedback ID.
   * @param body - Comment text.
   * @returns The created comment, or `null` on failure.
   */
  async addCommentTo(feedbackId: number, body: string): Promise<FeedbackComment | null> {
    this.errorState.set(null);

    try {
      const created = await this.api.addComment(feedbackId, body);
      this.#setComments(feedbackId, [...this.commentsFor(feedbackId), created]);
      return created;
    } catch (error) {
      this.errorState.set(getApiErrorMessage(error, 'Не удалось добавить уточнение'));
      return null;
    }
  }

  /** Replaces the cached thread of a feedback. */
  #setComments(feedbackId: number, comments: readonly FeedbackComment[]): void {
    this.commentsByFeedbackState.update((current) => {
      const next = new Map(current);
      next.set(feedbackId, [...comments]);
      return next;
    });
  }

  /**
   * Updates the status of a feedback entry.
   *
   * @param id - The feedback ID.
   * @param status - The new status.
   * @param authorReply - Author reply (required when status is REJECTED).
   * @returns The updated feedback, or `null` on failure.
   */
  async updateStatus(
    id: number,
    status: FeedbackStatus,
    authorReply?: string,
    version?: number,
  ): Promise<Feedback> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const updated = await this.api.updateStatus(id, status, authorReply, version);

      // Refresh the cache
      await this.loadMyFeedbacks(0, MAX_RECENT_FEEDBACKS);

      return updated;
    } catch (error) {
      const typed = toFeedbackApiError(error);
      if (typed) {
        this.errorState.set(typed.message);
        throw typed;
      }
      this.errorState.set(getApiErrorMessage(error, 'Не удалось обновить статус'));
      throw error;
    } finally {
      this.loadingState.set(false);
    }
  }

  /**
   * Changes the status with automatic recovery from a stale version.
   *
   * @remarks
   * If the backend answers `409 STALE_VERSION`, the current feedback is
   * re-fetched once and the same draft (status + reply) is retried with the
   * fresh `version`. A second conflict is propagated to the caller. The cached
   * list items and the pending badge are updated on success.
   *
   * @param id - The feedback ID.
   * @param status - The target status.
   * @param authorReply - Optional reply (required for `REJECTED`).
   * @param version - Known optimistic-locking version.
   * @returns The updated feedback.
   * @throws {FeedbackConflictError} For handled `400`/`403`/`409` failures.
   */
  async changeStatus(
    id: number,
    status: FeedbackStatus,
    authorReply?: string,
    version?: number,
  ): Promise<Feedback> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      let updated: Feedback;

      try {
        updated = await this.api.updateStatus(id, status, authorReply, version);
      } catch (error) {
        const typed = toFeedbackApiError(error);
        if (typed?.code !== 'STALE_VERSION') {
          throw error;
        }

        const fresh = await this.getById(id);
        const retryVersion = fresh?.version ?? typed.currentVersion;
        updated = await this.api.updateStatus(id, status, authorReply, retryVersion);
      }

      this.#replaceCachedFeedback(updated);
      void this.refreshPendingCount();
      return updated;
    } catch (error) {
      const typed = toFeedbackApiError(error);
      if (typed) {
        this.errorState.set(typed.message);
        throw typed;
      }
      this.errorState.set(getApiErrorMessage(error, 'Не удалось обновить статус'));
      throw error;
    } finally {
      this.loadingState.set(false);
    }
  }

  /** Replaces a cached feedback in both list selections. */
  #replaceCachedFeedback(updated: Feedback): void {
    const replace = (items: readonly Feedback[]): Feedback[] =>
      items.map((item) => (item.id === updated.id ? { ...item, ...updated } : item));
    this.myFeedbacksState.update(replace);
    this.allFeedbacksState.update(replace);
  }

  /**
   * Refreshes the pending feedback count for the badge.
   *
   * @remarks
   * The scope (own / own content / all) is resolved by the server from the
   * current user's role, so no argument is passed.
   */
  async refreshPendingCount(): Promise<void> {
    try {
      this.pendingCountState.set(await this.api.countPending());
    } catch {
      // Badge is non-critical — keep the previous value on failure.
    }
  }

  /**
   * Clears the cached user feedbacks.
   *
   * @remarks
   * Call on navigation away from learning pages to avoid stale deduplication data.
   */
  clearMyFeedbacks(): void {
    this.myFeedbacksState.set([]);
  }

  /**
   * Loads all feedbacks with optional filters (for author/admin panel).
   *
   * @remarks
   * Server-side filtering by contentAuthorId for authors; admins see all.
   * Used by `/tools/feedback` and `/admin/feedback` routes.
   */
  async loadAllFeedbacks(params: FeedbackListParams): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const response = await this.api.list(params);
      const feedbacks = (response.data ?? []).map((fb) => ({
        ...fb,
        entityId: fb.entityId !== undefined && fb.entityId !== null ? String(fb.entityId) : null,
      })) as Feedback[];
      this.allFeedbacksState.set(feedbacks);
      this.allFeedbacksTotal.set(response.total ?? feedbacks.length);
    } catch {
      this.errorState.set('Не удалось загрузить отзывы');
    } finally {
      this.loadingState.set(false);
    }
  }

  /**
   * Clears the cached all feedbacks.
   */
  clearAllFeedbacks(): void {
    this.allFeedbacksState.set([]);
    this.allFeedbacksTotal.set(0);
  }

  // ── Role-based list actions ──

  /**
   * Switches the list scope and reloads.
   *
   * @param scope - `my` uses `GET /feedback/my`, the other scopes use
   * `GET /feedback` with the server-side role scope.
   * @param options - Pass `{ reload: false }` to only update state.
   */
  async setScope(scope: FeedbackScope, options: { reload?: boolean } = {}): Promise<void> {
    if (this.scopeState() === scope) {
      return;
    }
    this.scopeState.set(scope);
    this.pageState.set(0);
    if (options.reload !== false) {
      await this.reload();
    }
  }

  /**
   * Merges a filter patch, resets the page to `0` and reloads.
   *
   * @param partial - Filter fields to replace (arrays).
   * @param options - Pass `{ reload: false }` to only update state.
   */
  async setFilters(
    partial: Partial<FeedbackFilterState>,
    options: { reload?: boolean } = {},
  ): Promise<void> {
    this.filtersState.update((current) => ({ ...current, ...partial }));
    this.pageState.set(0);
    if (options.reload !== false) {
      await this.reload();
    }
  }

  /**
   * Sets the zero-based page index and reloads.
   *
   * @param page - Page index (clamped to `>= 0`).
   * @param options - Pass `{ reload: false }` to only update state.
   */
  async setPage(page: number, options: { reload?: boolean } = {}): Promise<void> {
    const next = Math.max(0, Math.floor(page));
    if (next === this.pageState()) {
      return;
    }
    this.pageState.set(next);
    if (options.reload !== false) {
      await this.reload();
    }
  }

  /**
   * Sets the page size (clamped to `1..100`), resets the page and reloads.
   *
   * @param size - Requested page size.
   * @param options - Pass `{ reload: false }` to only update state.
   */
  async setSize(size: number, options: { reload?: boolean } = {}): Promise<void> {
    const next = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(size)));
    this.sizeState.set(next);
    this.pageState.set(0);
    if (options.reload !== false) {
      await this.reload();
    }
  }

  /**
   * Sets the sort expression, resets the page and reloads.
   *
   * @param sort - `property,direction`, or `null` for the server default.
   * @param options - Pass `{ reload: false }` to only update state.
   */
  async setSort(sort: string | null, options: { reload?: boolean } = {}): Promise<void> {
    this.sortState.set(sort || null);
    this.pageState.set(0);
    if (options.reload !== false) {
      await this.reload();
    }
  }

  /**
   * Clears all filters, resets the page and reloads.
   *
   * @param options - Pass `{ reload: false }` to only update state.
   */
  async resetFilters(options: { reload?: boolean } = {}): Promise<void> {
    this.filtersState.set(createEmptyFilters());
    this.pageState.set(0);
    if (options.reload !== false) {
      await this.reload();
    }
  }

  /**
   * Reloads the current scope using the stored filters, page, size and sort.
   *
   * @remarks
   * `my` uses `GET /feedback/my`; `my-content` and `all` both use
   * `GET /feedback`, where the server applies the role-based scope. Empty
   * filter arrays are omitted from the request.
   */
  async reload(): Promise<void> {
    const filters = this.filtersState();
    const pageable = { page: this.pageState(), size: this.sizeState() };
    const common: Omit<FeedbackListParams, 'pageable' | 'sort'> = {
      ...(filters.status.length ? { status: [...filters.status] } : {}),
      ...(filters.severity.length ? { severity: [...filters.severity] } : {}),
      ...(filters.feedbackType.length ? { feedbackType: [...filters.feedbackType] } : {}),
      ...(filters.entityType.length ? { entityType: filters.entityType[0] } : {}),
      ...(filters.entityId.length ? { entityId: filters.entityId[0] } : {}),
    };

    if (this.scopeState() === 'my') {
      await this.loadMyFeedbacks(pageable.page, pageable.size, common);
      return;
    }

    await this.loadAllFeedbacks({
      pageable,
      ...common,
      ...(this.sortState() ? { sort: this.sortState() as string } : {}),
    });
  }
}
