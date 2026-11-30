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
  list(params: { pageable: Pageable }): Promise<FeedbackListResponse>;

  /**
   * Retrieves the current user's feedbacks.
   *
   * @param params - Pagination parameters.
   * @returns Promise resolving to the paginated list.
   */
  myFeedbacks(params: { pageable: Pageable }): Promise<FeedbackListResponse>;

  /**
   * Updates the status of a feedback entry.
   *
   * @param id - The feedback ID.
   * @param status - The new status.
   * @param authorReply - Author reply (required when status is REJECTED).
   * @returns Promise resolving to the updated feedback.
   */
  updateStatus(id: number, status: FeedbackStatus, authorReply?: string): Promise<Feedback>;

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
   * @param contentAuthorId - The content author ID (for author badge).
   * @returns Promise resolving to the count.
   */
  countPending(contentAuthorId: number): Promise<number>;
};
