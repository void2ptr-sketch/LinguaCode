import { Injectable, computed, inject, signal } from '@angular/core';

import { getApiErrorMessage } from '../../../shared/api/api-error.utils';
import { FeedbackApiService } from '../api/feedback.service';
import { toFeedbackConflictError } from './feedback.errors';
import {
  type Feedback,
  type FeedbackActiveParams,
  type FeedbackComment,
  type FeedbackCreateRequest,
  type FeedbackSeverity,
  type FeedbackStatus,
  type FeedbackType,
  type FeedbackUpdateRequest,
  type Pageable,
} from './feedback.types';

/** Maximum number of recent feedbacks to cache for deduplication. */
const MAX_RECENT_FEEDBACKS = 50;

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

  /** Count of NEW + UNDER_REVIEW feedbacks. */
  readonly pendingCount = computed(() => {
    return this.myFeedbacks().filter((fb) => fb.status === 'NEW' || fb.status === 'UNDER_REVIEW')
      .length;
  });

  // ── All feedbacks (for author/admin panel) ──

  private readonly allFeedbacksState = signal<readonly Feedback[]>([]);
  readonly allFeedbacks = this.allFeedbacksState.asReadonly();

  private readonly allFeedbacksTotal = signal(0);
  readonly allFeedbacksTotalSignal = this.allFeedbacksTotal.asReadonly();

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
   * Loads the current user's recent feedbacks for deduplication.
   *
   * @remarks
   * Fetches the last N feedbacks (MAX_RECENT_FEEDBACKS) and caches them.
   * Used by the feedback widget to detect if the user already submitted
   * feedback for a specific card/entity.
   *
   * Invalidate on navigation away from learning pages.
   */
  async loadMyFeedbacks(page = 0, pageSize = MAX_RECENT_FEEDBACKS): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const response = await this.api.myFeedbacks({ pageable: { page, size: pageSize } });
      const feedbacks = (response.data ?? []).map((fb) => ({
        ...fb,
        entityId: fb.entityId !== undefined && fb.entityId !== null ? String(fb.entityId) : null,
      })) as Feedback[];
      this.myFeedbacksState.set(feedbacks);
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
  ): Promise<Feedback | null> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const updated = await this.api.updateStatus(id, status, authorReply, version);

      // Refresh the cache
      await this.loadMyFeedbacks(0, MAX_RECENT_FEEDBACKS);

      return updated;
    } catch (error) {
      this.errorState.set(getApiErrorMessage(error, 'Не удалось обновить статус'));
      return null;
    } finally {
      this.loadingState.set(false);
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
  async loadAllFeedbacks(params: {
    pageable: Pageable;
    status?: FeedbackStatus;
    severity?: FeedbackSeverity;
    entityType?: string;
    entityId?: string | null;
    userId?: number;
  }): Promise<void> {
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
}
