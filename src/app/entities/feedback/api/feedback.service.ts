import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { FeedbackService as OrvalFeedbackService } from '../../../shared/api/generated/feedback';
import type { FeedbackPort } from './feedback.port';
import type {
  Feedback,
  FeedbackActiveParams,
  FeedbackComment,
  FeedbackCreateRequest,
  FeedbackListParams,
  FeedbackListResponse,
  FeedbackMyFeedbacksParams,
  FeedbackStatus,
  FeedbackStatusUpdateRequest,
  FeedbackUpdateRequest,
  ReferenceOptionDto,
} from '../models/feedback.types';

/**
 * Normalizes a backend reference code to the frontend enum format.
 *
 * @remarks
 * The backend `ReferenceOptionResponse.from()` returns codes in
 * `lowercase-with-dashes` form (e.g. `wrong-text`, `needs-code`, `high`),
 * while the feedback enums use `UPPER_SNAKE_CASE` (`WRONG_TEXT`,
 * `NEEDS_CODE`, `HIGH`). Mock responses and already-normalized codes pass
 * through unchanged.
 *
 * @param code - Raw code from the reference endpoint.
 * @returns Normalized `UPPER_SNAKE_CASE` code, or `null` when absent.
 */
function normalizeReferenceCode(code: string | undefined): string | null {
  if (!code) {
    return null;
  }
  return code.trim().toUpperCase().replace(/-/g, '_');
}

/**
 * Normalizes reference options to the frontend enum code format.
 *
 * @remarks
 * Drops options without a code and rewrites `code` to `UPPER_SNAKE_CASE`.
 * Labels are left untouched — the feedback UI renders its own localized
 * labels keyed by the normalized code.
 *
 * @param options - Raw reference options from the backend.
 * @returns Options with normalized codes.
 */
function normalizeReferenceOptions(
  options: readonly ReferenceOptionDto[],
): readonly ReferenceOptionDto[] {
  const normalized: ReferenceOptionDto[] = [];
  for (const option of options) {
    const code = normalizeReferenceCode(option.code);
    if (code) {
      normalized.push({ ...option, code });
    }
  }
  return normalized;
}

/** Converts a frontend entity ID (`string | null`) to the Orval `number` type. */
function toOrvalEntityId(entityId: string | null | undefined): number | undefined {
  if (entityId === null || entityId === undefined || entityId === '') {
    return undefined;
  }
  const parsed = Number.parseInt(entityId, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Converts Orval feedback (numeric entityId) to frontend Feedback (string entityId). */
function toFrontendFeedback(fb: Record<string, unknown>): Feedback {
  const rawEntityId = fb['entityId'];
  return {
    id: fb['id'] as number,
    userId: fb['userId'] as number,
    entityType: fb['entityType'] as string,
    entityId: rawEntityId !== undefined && rawEntityId !== null ? String(rawEntityId) : null,
    feedbackType: fb['feedbackType'] as Feedback['feedbackType'],
    severity: fb['severity'] as Feedback['severity'],
    description: fb['description'] as string | undefined,
    suggestedFix: fb['suggestedFix'] as string | undefined,
    status: fb['status'] as Feedback['status'],
    resolvedBy: fb['resolvedBy'] as number | undefined,
    resolvedAt: fb['resolvedAt'] as string | undefined,
    contentAuthorId: fb['contentAuthorId'] as number | undefined,
    authorReply: fb['authorReply'] as string | undefined,
    entityName: fb['entityName'] as string | undefined,
    createdAt: fb['createdAt'] as string,
    updatedAt: fb['updatedAt'] as string,
    version: fb['version'] as number | undefined,
  };
}

/** Converts an Orval feedback comment to the frontend shape. */
function toFrontendComment(comment: Record<string, unknown>): FeedbackComment {
  return {
    id: comment['id'] as number,
    feedbackId: comment['feedbackId'] as number,
    authorId: comment['authorId'] as number,
    body: comment['body'] as string,
    createdAt: comment['createdAt'] as string,
  };
}

/**
 * HTTP API service for feedback operations.
 *
 * @remarks
 * Wraps the Orval-generated `FeedbackService` with Promise-based methods.
 * Implements the `FeedbackPort` data-access contract.
 *
 * Mock interceptor (`feedback.mock.interceptor.ts`) handles requests when
 * `useFeedbackApiMock` is `true` in the environment config.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackApiService implements FeedbackPort {
  private readonly orval = inject(OrvalFeedbackService);

  /**
   * Creates a new feedback entry.
   *
   * @param request - The feedback creation request.
   * @returns Promise resolving to the created feedback.
   */
  async create(request: FeedbackCreateRequest): Promise<Feedback> {
    // APP-level feedback has no entity: omit `entityId` instead of sending `0`.
    const orvalRequest: Parameters<typeof this.orval.feedbackCreate>[0] = {
      entityType: request.entityType,
      ...(request.entityId !== null ? { entityId: toOrvalEntityId(request.entityId) } : {}),
      feedbackType: request.feedbackType,
      severity: request.severity,
      description: request.description,
      suggestedFix: request.suggestedFix,
    };
    return firstValueFrom(this.orval.feedbackCreate(orvalRequest)).then((res) =>
      toFrontendFeedback(res.data as Record<string, unknown>),
    );
  }

  /**
   * Retrieves feedback by ID.
   *
   * @param id - The feedback ID.
   * @returns Promise resolving to the feedback.
   */
  async getById(id: number): Promise<Feedback> {
    return firstValueFrom(this.orval.feedbackGetById(id)).then((res) =>
      toFrontendFeedback(res.data as Record<string, unknown>),
    );
  }

  /**
   * Retrieves paginated feedback list with optional filters.
   *
   * @param params - Filter parameters and pagination.
   * @returns Promise resolving to the paginated list.
   */
  async list(params: FeedbackListParams): Promise<FeedbackListResponse> {
    // Frontend enum values match the Orval `*Item[]` unions, so the arrays can
    // be forwarded as-is; the whole object is cast to the generated params type.
    const orvalParams = {
      pageable: params.pageable,
      entityId: toOrvalEntityId(params.entityId),
      ...(params.status?.length ? { status: params.status } : {}),
      ...(params.severity?.length ? { severity: params.severity } : {}),
      ...(params.feedbackType?.length ? { feedbackType: params.feedbackType } : {}),
      ...(params.entityType ? { entityType: params.entityType } : {}),
      ...(params.userId !== undefined ? { userId: params.userId } : {}),
      ...(params.sort ? { sort: params.sort } : {}),
    } as Parameters<typeof this.orval.feedbackListAll>[0];
    return firstValueFrom(this.orval.feedbackListAll(orvalParams)).then(
      (res) => res as FeedbackListResponse,
    );
  }

  /**
   * Retrieves the current user's feedbacks.
   *
   * @param params - Pagination and optional entity filters.
   * @returns Promise resolving to the paginated list.
   */
  async myFeedbacks(params: FeedbackMyFeedbacksParams): Promise<FeedbackListResponse> {
    const orvalParams = {
      pageable: params.pageable,
      entityId: toOrvalEntityId(params.entityId),
      ...(params.status?.length ? { status: params.status } : {}),
      ...(params.severity?.length ? { severity: params.severity } : {}),
      ...(params.feedbackType?.length ? { feedbackType: params.feedbackType } : {}),
      ...(params.entityType ? { entityType: params.entityType } : {}),
      ...(params.active !== undefined ? { active: params.active } : {}),
    } as Parameters<typeof this.orval.feedbackMyFeedback>[0];
    return firstValueFrom(this.orval.feedbackMyFeedback(orvalParams)).then(
      (res) => res as FeedbackListResponse,
    );
  }

  /**
   * Retrieves the current user's active feedback for a target.
   *
   * @param params - Entity type and optional entity ID / feedback type.
   * @returns Promise resolving to the active feedback, or `null` when absent.
   */
  async getActive(params: FeedbackActiveParams): Promise<Feedback | null> {
    const orvalParams = {
      entityType: params.entityType,
      entityId: toOrvalEntityId(params.entityId),
      feedbackType: params.feedbackType,
    } as Parameters<typeof this.orval.feedbackGetActive>[0];
    return firstValueFrom(this.orval.feedbackGetActive(orvalParams)).then((res) => {
      const data = (res as { data?: Record<string, unknown> } | null)?.data;
      return data ? toFrontendFeedback(data) : null;
    });
  }

  /**
   * Updates feedback content; only the author may edit a `NEW` feedback.
   *
   * @param id - The feedback ID.
   * @param request - Partial content update.
   * @returns Promise resolving to the updated feedback.
   */
  async update(id: number, request: FeedbackUpdateRequest): Promise<Feedback> {
    return firstValueFrom(
      this.orval.feedbackUpdate(id, request as Parameters<typeof this.orval.feedbackUpdate>[1]),
    ).then((res) => toFrontendFeedback(res.data as Record<string, unknown>));
  }

  /**
   * Adds a clarification comment to an active feedback.
   *
   * @param id - The feedback ID.
   * @param body - Comment text.
   * @returns Promise resolving to the created comment.
   */
  async addComment(id: number, body: string): Promise<FeedbackComment> {
    return firstValueFrom(this.orval.feedbackAddComment(id, { body })).then((res) =>
      toFrontendComment(res.data as Record<string, unknown>),
    );
  }

  /**
   * Retrieves clarifications of a feedback ordered by creation time.
   *
   * @param id - The feedback ID.
   * @returns Promise resolving to the comments.
   */
  async listComments(id: number): Promise<readonly FeedbackComment[]> {
    return firstValueFrom(this.orval.feedbackListComments(id)).then((res) =>
      (res.data ?? []).map((comment) => toFrontendComment(comment as Record<string, unknown>)),
    );
  }

  /**
   * Updates the status of a feedback entry.
   *
   * @param id - The feedback ID.
   * @param status - The new status.
   * @param authorReply - Author reply (required when status is REJECTED).
   * @returns Promise resolving to the updated feedback.
   */
  async updateStatus(
    id: number,
    status: FeedbackStatus,
    authorReply?: string,
    version?: number,
  ): Promise<Feedback> {
    const request: FeedbackStatusUpdateRequest = { status, authorReply, version };
    return firstValueFrom(this.orval.feedbackUpdateStatus(id, request)).then((res) =>
      toFrontendFeedback(res.data as Record<string, unknown>),
    );
  }

  /**
   * Retrieves feedback type definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  async listTypes(): Promise<readonly ReferenceOptionDto[]> {
    return firstValueFrom(this.orval.listAll3())
      .then((res) => res.data ?? [])
      .then((options) => normalizeReferenceOptions(options));
  }

  /**
   * Retrieves feedback status definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  async listStatuses(): Promise<readonly ReferenceOptionDto[]> {
    return firstValueFrom(this.orval.listAll4())
      .then((res) => res.data ?? [])
      .then((options) => normalizeReferenceOptions(options));
  }

  /**
   * Retrieves feedback severity definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  async listSeverities(): Promise<readonly ReferenceOptionDto[]> {
    return firstValueFrom(this.orval.listAll5())
      .then((res) => res.data ?? [])
      .then((options) => normalizeReferenceOptions(options));
  }

  /**
   * Counts pending (NEW + UNDER_REVIEW) feedbacks for badge display.
   *
   * @remarks
   * The role-dependent scope is resolved by the server; `contentAuthorId` is
   * optional and honoured for administrators only.
   *
   * @param contentAuthorId - Optional content author ID (admin narrowing).
   * @returns Promise resolving to the count.
   */
  async countPending(contentAuthorId?: number): Promise<number> {
    return firstValueFrom(
      this.orval.feedbackCountPending({ ...(contentAuthorId ? { contentAuthorId } : {}) }),
    ).then((res) => Number(res.data ?? 0));
  }
}
