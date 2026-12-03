/**
 * Feedback error helpers.
 *
 * @remarks
 * Normalizes HTTP failures into machine-readable feedback errors so the UI can
 * react to conflict codes (`STALE_VERSION`, `FEEDBACK_NOT_EDITABLE`, …) instead
 * of showing the raw backend message.
 */
import { toHttpApiError } from '../../../shared/api/api-error.utils';

import { FeedbackConflictError, type FeedbackErrorCode } from './feedback.types';

/** Codes the frontend knows how to handle. */
const KNOWN_CODES: readonly FeedbackErrorCode[] = [
  'ACTIVE_FEEDBACK_EXISTS',
  'FEEDBACK_NOT_EDITABLE',
  'FEEDBACK_CLOSED',
  'STALE_VERSION',
  'INVALID_STATUS_TRANSITION',
];

/** Localized messages shown to the user, keyed by conflict code. */
export const FEEDBACK_ERROR_MESSAGES: Record<FeedbackErrorCode, string> = {
  ACTIVE_FEEDBACK_EXISTS: 'Уже есть активное обращение по этой сущности',
  FEEDBACK_NOT_EDITABLE:
    'Обращение уже на рассмотрении. Содержание изменить нельзя, но можно добавить уточнение',
  FEEDBACK_CLOSED: 'Обращение закрыто — можно отправить новое',
  STALE_VERSION: 'Обращение изменилось в другой сессии. Проверьте данные и сохраните ещё раз',
  INVALID_STATUS_TRANSITION: 'Такой переход статуса недоступен. Обновите данные и повторите',
};

/** Reads the error body as a plain record. */
function readBody(error: unknown): Record<string, unknown> | null {
  return toHttpApiError(error).body as Record<string, unknown> | null;
}

/** Whether the failure is an HTTP `409 Conflict`. */
export function isFeedbackConflict(error: unknown): boolean {
  return toHttpApiError(error).status === 409;
}

/** Reads the machine-readable conflict code, when present and known. */
export function readFeedbackErrorCode(error: unknown): FeedbackErrorCode | null {
  const raw = readBody(error)?.['error'];
  if (typeof raw !== 'string') {
    return null;
  }
  return KNOWN_CODES.includes(raw as FeedbackErrorCode) ? (raw as FeedbackErrorCode) : null;
}

/** Reads `existingFeedbackId` from a conflict error body, when present. */
export function readExistingFeedbackId(error: unknown): number | null {
  const raw = readBody(error)?.['existingFeedbackId'];
  return typeof raw === 'number' ? raw : null;
}

/** Reads `currentVersion` from a conflict error body, when present. */
export function readCurrentVersion(error: unknown): number | null {
  const raw = readBody(error)?.['currentVersion'];
  return typeof raw === 'number' ? raw : null;
}

/**
 * Converts an HTTP conflict into a typed `FeedbackConflictError`.
 *
 * @param error - The original failure.
 * @returns A typed conflict error, or `null` when the failure is not a `409`.
 */
export function toFeedbackConflictError(error: unknown): FeedbackConflictError | null {
  if (!isFeedbackConflict(error)) {
    return null;
  }

  const code = readFeedbackErrorCode(error);
  const message = code ? FEEDBACK_ERROR_MESSAGES[code] : 'Не удалось изменить обращение';

  return new FeedbackConflictError(
    message,
    readExistingFeedbackId(error),
    code,
    readCurrentVersion(error) ?? undefined,
  );
}
