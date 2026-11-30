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

import type { FeedbackCreateRequest as OrvalFeedbackCreateRequest } from '../../../shared/api/generated/models/feedbackCreateRequest';
import type { FeedbackList as OrvalFeedbackList } from '../../../shared/api/generated/models/feedbackList';
import type { FeedbackResponse as OrvalFeedbackResponse } from '../../../shared/api/generated/models/feedbackResponse';
import type { FeedbackStatusUpdateRequest as OrvalFeedbackStatusUpdateRequest } from '../../../shared/api/generated/models/feedbackStatusUpdateRequest';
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

// ── API wrappers ──

export type FeedbackListResponse = OrvalFeedbackList;

export type FeedbackApiResponse = OrvalFeedbackResponse;

export type FeedbackStatusUpdateRequest = OrvalFeedbackStatusUpdateRequest;

// ── Shared ──

export type { Pageable };

/** Reference dictionary option (re-exported from Orval). */
export type ReferenceOptionDto = OrvalReferenceOptionDto;
