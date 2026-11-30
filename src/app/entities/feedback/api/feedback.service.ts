import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { FeedbackService as OrvalFeedbackService } from '../../../shared/api/generated/feedback';
import type { FeedbackPort } from './feedback.port';
import type {
  Feedback,
  FeedbackCreateRequest,
  FeedbackListResponse,
  FeedbackStatus,
  FeedbackStatusUpdateRequest,
  Pageable,
  ReferenceOptionDto,
} from '../models/feedback.types';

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
    // Convert entityId: number | null → number for Orval (null → 0 for app-level feedback)
    const orvalRequest: Parameters<typeof this.orval.feedbackCreate>[0] = {
      entityType: request.entityType,
      entityId: request.entityId ?? 0,
      feedbackType: request.feedbackType,
      severity: request.severity,
      description: request.description,
      suggestedFix: request.suggestedFix,
    };
    return firstValueFrom(this.orval.feedbackCreate(orvalRequest)).then(
      (res) => res.data as Feedback,
    );
  }

  /**
   * Retrieves feedback by ID.
   *
   * @param id - The feedback ID.
   * @returns Promise resolving to the feedback.
   */
  async getById(id: number): Promise<Feedback> {
    return firstValueFrom(this.orval.feedbackGetById(id)).then((res) => res.data as Feedback);
  }

  /**
   * Retrieves paginated feedback list with optional filters.
   *
   * @param params - Filter parameters and pagination.
   * @returns Promise resolving to the paginated list.
   */
  async list(params: { pageable: Pageable }): Promise<FeedbackListResponse> {
    return firstValueFrom(
      this.orval.feedbackListAll(params as Parameters<typeof this.orval.feedbackListAll>[0]),
    ).then((res) => res as FeedbackListResponse);
  }

  /**
   * Retrieves the current user's feedbacks.
   *
   * @param params - Pagination parameters.
   * @returns Promise resolving to the paginated list.
   */
  async myFeedbacks(params: { pageable: Pageable }): Promise<FeedbackListResponse> {
    return firstValueFrom(
      this.orval.feedbackMyFeedback(params as Parameters<typeof this.orval.feedbackMyFeedback>[0]),
    ).then((res) => res as FeedbackListResponse);
  }

  /**
   * Updates the status of a feedback entry.
   *
   * @param id - The feedback ID.
   * @param status - The new status.
   * @param authorReply - Author reply (required when status is REJECTED).
   * @returns Promise resolving to the updated feedback.
   */
  async updateStatus(id: number, status: FeedbackStatus, authorReply?: string): Promise<Feedback> {
    const request: FeedbackStatusUpdateRequest = { status, authorReply };
    return firstValueFrom(this.orval.feedbackUpdateStatus(id, request)).then(
      (res) => res.data as Feedback,
    );
  }

  /**
   * Retrieves feedback type definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  async listTypes(): Promise<readonly ReferenceOptionDto[]> {
    return firstValueFrom(this.orval.listAll3()).then((res) => res.data ?? []);
  }

  /**
   * Retrieves feedback status definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  async listStatuses(): Promise<readonly ReferenceOptionDto[]> {
    return firstValueFrom(this.orval.listAll4()).then((res) => res.data ?? []);
  }

  /**
   * Retrieves feedback severity definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  async listSeverities(): Promise<readonly ReferenceOptionDto[]> {
    return firstValueFrom(this.orval.listAll5()).then((res) => res.data ?? []);
  }

  /**
   * Counts pending (NEW + UNDER_REVIEW) feedbacks for badge display.
   *
   * @param contentAuthorId - The content author ID (for author badge).
   * @returns Promise resolving to the count.
   */
  async countPending(contentAuthorId: number): Promise<number> {
    return firstValueFrom(this.orval.feedbackCountPending({ contentAuthorId })).then((res) =>
      Number(res.data ?? 0),
    );
  }
}
