/**
 * Feedback domain types.
 *
 * @remarks
 * Re-exports Orval-generated types and adds frontend-specific aliases
 * where the generated `interface` is replaced with `type` for consistency
 * with the project convention (`prefer type over interface`).
 *
 * @see `shared/api/generated/models/feedback.ts` (Orval source)
 */

import type { FeedbackComment as OrvalFeedbackComment } from '../../../shared/api/generated/models/feedbackComment';
import type { FeedbackCommentCreateRequest as OrvalFeedbackCommentCreateRequest } from '../../../shared/api/generated/models/feedbackCommentCreateRequest';
import type { FeedbackCreateRequest as OrvalFeedbackCreateRequest } from '../../../shared/api/generated/models/feedbackCreateRequest';
import type { FeedbackList as OrvalFeedbackList } from '../../../shared/api/generated/models/feedbackList';
import type { FeedbackResponse as OrvalFeedbackResponse } from '../../../shared/api/generated/models/feedbackResponse';
import type { FeedbackStatusUpdateRequest as OrvalFeedbackStatusUpdateRequest } from '../../../shared/api/generated/models/feedbackStatusUpdateRequest';
import type { FeedbackUpdateRequest as OrvalFeedbackUpdateRequest } from '../../../shared/api/generated/models/feedbackUpdateRequest';
import type { ReferenceOptionDto as OrvalReferenceOptionDto } from '../../../shared/api/generated/models/referenceOptionDto';
import { FeedbackFeedbackType } from '../../../shared/api/generated/models/feedbackFeedbackType';
import { FeedbackSeverity as OrvalFeedbackSeverity } from '../../../shared/api/generated/models/feedbackSeverity';
import { FeedbackStatus as OrvalFeedbackStatus } from '../../../shared/api/generated/models/feedbackStatus';
import type { Pageable } from '../../../shared/api/generated/models/pageable';

// ── Enums (from Orval) — re-export with project names ──

export type FeedbackType = (typeof FeedbackFeedbackType)[keyof typeof FeedbackFeedbackType];
export { FeedbackFeedbackType };

export type FeedbackSeverity = (typeof OrvalFeedbackSeverity)[keyof typeof OrvalFeedbackSeverity];
export { OrvalFeedbackSeverity };

export type FeedbackStatus = (typeof OrvalFeedbackStatus)[keyof typeof OrvalFeedbackStatus];
export { OrvalFeedbackStatus };

// ── Entities ──

/**
 * Content feedback entity.
 *
 * @remarks
 * Maps directly to the backend `learning_feedbacks` row.
 * `id` is numeric on the backend; frontend keeps it as number for consistency.
 * `entityId` is `string | null` — `null` for app-level feedback (entityType: 'APP').
 */
export type Feedback = {
  id: number;
  userId: number;
  entityType: string;
  entityId: string | null;
  feedbackType: FeedbackType;
  severity: FeedbackSeverity;
  description?: string;
  suggestedFix?: string;
  status: FeedbackStatus;
  resolvedBy?: number;
  resolvedAt?: string;
  contentAuthorId?: number;
  authorReply?: string;
  entityName?: string;
  createdAt: string;
  updatedAt: string;
  /** Optimistic-locking version returned by the backend. */
  version?: number;
};

/**
 * Feedback creation request.
 *
 * @remarks
 * `entityId` is `string | null` — `null` for app-level feedback (entityType: 'APP').
 */
export type FeedbackCreateRequest = Omit<OrvalFeedbackCreateRequest, 'entityId'> & {
  entityId: string | null;
};

/** Partial content update of a `NEW` feedback (author only). */
export type FeedbackUpdateRequest = Omit<
  OrvalFeedbackUpdateRequest,
  'feedbackType' | 'severity'
> & {
  feedbackType?: FeedbackType;
  severity?: FeedbackSeverity;
};

/** Clarification comment on an active feedback. */
export type FeedbackComment = OrvalFeedbackComment & {
  id: number;
  feedbackId: number;
  authorId: number;
  body: string;
  createdAt: string;
};

export type FeedbackCommentCreateRequest = OrvalFeedbackCommentCreateRequest;

export type FeedbackCommentListResponse = {
  data?: FeedbackComment[];
  total?: number;
};

/** Parameters for looking up the current user's active feedback. */
export type FeedbackActiveParams = {
  entityType: string;
  entityId?: string | null;
  feedbackType?: FeedbackType;
};

/**
 * Channel used to notify the user about the feedback result.
 *
 * @remarks
 * Stored in `UserPreferences.feedbackResultChannel`. Type only for F1 — the
 * settings UI (F5) decides which channels are exposed.
 */
export type FeedbackNotifyChannel = 'NONE' | 'IN_APP' | 'EMAIL' | 'BOTH';

/** Parameters for the current user's feedback list. */
export type FeedbackMyFeedbacksParams = {
  pageable: Pageable;
  status?: FeedbackStatus[];
  severity?: FeedbackSeverity[];
  feedbackType?: FeedbackType[];
  entityType?: string;
  entityId?: string | null;
  active?: boolean;
};

/** Parameters for the author/admin feedback list. */
export type FeedbackListParams = {
  pageable: Pageable;
  status?: FeedbackStatus[];
  severity?: FeedbackSeverity[];
  feedbackType?: FeedbackType[];
  entityType?: string;
  entityId?: string | null;
  /** Reporting user filter; honoured by the backend for administrators only. */
  userId?: number;
  /** Sort in `property,direction` format (`createdAt,updatedAt,severity,status`). */
  sort?: string;
};

/**
 * Role-dependent source of the feedback list.
 *
 * @remarks
 * - `my` — the current user's own feedbacks (`GET /feedback/my`);
 * - `my-content` — feedbacks for the author's content (`GET /feedback`, server scope);
 * - `all` — every feedback (`GET /feedback`, administrator scope).
 */
export type FeedbackScope = 'my' | 'my-content' | 'all';

/**
 * Filter selection used by the role-based `/help/feedback` page.
 *
 * @remarks
 * Stored as arrays so the same shape can back multi-select controls and CSV
 * query parameters. The API currently accepts a single `entityType`/`entityId`,
 * so the store forwards the first selected value.
 */
export type FeedbackFilterState = {
  status: FeedbackStatus[];
  severity: FeedbackSeverity[];
  feedbackType: FeedbackType[];
  entityType: string[];
  entityId: string[];
};

// ── API wrappers ──

export type FeedbackListResponse = OrvalFeedbackList;

export type FeedbackApiResponse = OrvalFeedbackResponse;

export type FeedbackStatusUpdateRequest = OrvalFeedbackStatusUpdateRequest;

// ── Errors ──

/**
 * Machine-readable conflict codes returned by the feedback API (`409`).
 *
 * @remarks
 * The backend sends them in the `error` field of the JSON body. The UI maps
 * them to its own behaviour and localized messages instead of showing the raw
 * server text.
 */
export type FeedbackErrorCode =
  | 'ACTIVE_FEEDBACK_EXISTS'
  | 'FEEDBACK_NOT_EDITABLE'
  | 'FEEDBACK_CLOSED'
  | 'STALE_VERSION'
  | 'INVALID_STATUS_TRANSITION'
  | 'SELF_REVIEW_FORBIDDEN'
  | 'FORBIDDEN_SCOPE'
  | 'AUTHOR_REPLY_REQUIRED';

/**
 * Raised when the backend rejects a create/update because the user already has
 * an active feedback for the target, the feedback is no longer editable, or
 * its optimistic-locking `version` is stale.
 *
 * @remarks
 * Carries `existingFeedbackId` (when provided by the backend) so the UI can
 * switch to the "refine" mode of the existing feedback, plus `code` and
 * `currentVersion` for machine-readable recovery.
 */
export class FeedbackConflictError extends Error {
  readonly existingFeedbackId: number | null;

  /** Machine-readable conflict code, when provided by the backend. */
  readonly code: FeedbackErrorCode | null;

  /** Latest known version of the feedback (for `STALE_VERSION`). */
  readonly currentVersion?: number;

  /**
   * HTTP status of the failure.
   *
   * @remarks
   * `409` for conflicts, `403` for forbidden scopes / self-review and `400`
   * for invalid requests (for example a missing rejection reply).
   */
  readonly status: number;

  constructor(
    message: string,
    existingFeedbackId: number | null = null,
    code: FeedbackErrorCode | null = null,
    currentVersion?: number,
    status = 409,
  ) {
    super(message);
    this.name = 'FeedbackConflictError';
    this.existingFeedbackId = existingFeedbackId;
    this.code = code;
    this.currentVersion = currentVersion;
    this.status = status;
  }
}

// ── Shared ──

export type { Pageable };

/** Reference dictionary option (re-exported from Orval). */
export type ReferenceOptionDto = OrvalReferenceOptionDto;
