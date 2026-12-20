import type {
  Feedback,
  FeedbackActiveParams,
  FeedbackComment,
  FeedbackCreateRequest,
  FeedbackListParams,
  FeedbackListResponse,
  FeedbackMyFeedbacksParams,
  FeedbackStatus,
  FeedbackUpdateRequest,
  ReferenceOptionDto,
} from '../models/feedback.types';

/**
 * Data-access contract for feedback operations.
 *
 * @remarks
 * Implemented by `FeedbackApiService` (HTTP). Consumers depend on this port
 * so the data source can be swapped without changing callers.
 */
export type FeedbackPort = {
  /**
   * Creates a new feedback entry.
   *
   * @param request - The feedback creation request.
   * @returns Promise resolving to the created feedback.
   */
  create(request: FeedbackCreateRequest): Promise<Feedback>;

  /**
   * Retrieves feedback by ID.
   *
   * @param id - The feedback ID.
   * @returns Promise resolving to the feedback.
   */
  getById(id: number): Promise<Feedback>;

  /**
   * Retrieves paginated feedback list with optional filters.
   *
   * @param params - Filter parameters and pagination.
   * @returns Promise resolving to the paginated list.
   */
  list(params: FeedbackListParams): Promise<FeedbackListResponse>;

  /**
   * Retrieves the current user's feedbacks.
   *
   * @param params - Pagination and optional entity filters.
   * @returns Promise resolving to the paginated list.
   */
  myFeedbacks(params: FeedbackMyFeedbacksParams): Promise<FeedbackListResponse>;

  /**
   * Retrieves the current user's active feedback for a target.
   *
   * @param params - Entity type and optional entity ID / feedback type.
   * @returns Promise resolving to the active feedback, or `null` when absent.
   */
  getActive(params: FeedbackActiveParams): Promise<Feedback | null>;

  /**
   * Updates feedback content; only the author may edit a `NEW` feedback.
   *
   * @param id - The feedback ID.
   * @param request - Partial content update.
   * @returns Promise resolving to the updated feedback.
   */
  update(id: number, request: FeedbackUpdateRequest): Promise<Feedback>;

  /**
   * Adds a clarification comment to an active feedback.
   *
   * @param id - The feedback ID.
   * @param body - Comment text.
   * @returns Promise resolving to the created comment.
   */
  addComment(id: number, body: string): Promise<FeedbackComment>;

  /**
   * Retrieves clarifications of a feedback ordered by creation time.
   *
   * @param id - The feedback ID.
   * @returns Promise resolving to the comments.
   */
  listComments(id: number): Promise<readonly FeedbackComment[]>;

  /**
   * Updates the status of a feedback entry.
   *
   * @param id - The feedback ID.
   * @param status - The new status.
   * @param authorReply - Author reply (required when status is REJECTED).
   * @param version - Optimistic-locking version.
   * @returns Promise resolving to the updated feedback.
   */
  updateStatus(
    id: number,
    status: FeedbackStatus,
    authorReply?: string,
    version?: number,
  ): Promise<Feedback>;

  /**
   * Retrieves feedback type definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  listTypes(): Promise<readonly ReferenceOptionDto[]>;

  /**
   * Retrieves feedback status definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  listStatuses(): Promise<readonly ReferenceOptionDto[]>;

  /**
   * Retrieves feedback severity definitions.
   *
   * @returns Promise resolving to the list of reference options.
   */
  listSeverities(): Promise<readonly ReferenceOptionDto[]>;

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
  countPending(contentAuthorId?: number): Promise<number>;
};
