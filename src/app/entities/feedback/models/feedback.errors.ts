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
  'SELF_REVIEW_FORBIDDEN',
  'FORBIDDEN_SCOPE',
  'AUTHOR_REPLY_REQUIRED',
];

/** HTTP statuses that carry a machine-readable feedback error code. */
const HANDLED_STATUSES: readonly number[] = [400, 403, 409];

/** Localized messages shown to the user, keyed by feedback error code. */
export const FEEDBACK_ERROR_MESSAGES: Record<FeedbackErrorCode, string> = {
  ACTIVE_FEEDBACK_EXISTS: 'Уже есть активное обращение по этой сущности',
  FEEDBACK_NOT_EDITABLE:
    'Обращение уже на рассмотрении. Содержание изменить нельзя, но можно добавить уточнение',
  FEEDBACK_CLOSED: 'Обращение закрыто — можно отправить новое',
  STALE_VERSION: 'Обращение изменилось в другой сессии. Проверьте данные и сохраните ещё раз',
  INVALID_STATUS_TRANSITION: 'Такой переход статуса недоступен. Обновите данные и повторите',
  SELF_REVIEW_FORBIDDEN: 'Нельзя разобрать собственное обращение',
  FORBIDDEN_SCOPE: 'Недостаточно прав для этого действия',
  AUTHOR_REPLY_REQUIRED: 'Для отклонения обращения нужно указать причину',
};

/** Fallback message for a handled status without a known code. */
function defaultMessage(status: number): string {
  if (status === 403) {
    return 'Недостаточно прав для этого действия';
  }
  if (status === 400) {
    return 'Некорректный запрос';
  }
  return 'Не удалось изменить обращение';
}

/** Reads the error body as a plain record. */
function readBody(error: unknown): Record<string, unknown> | null {
  return toHttpApiError(error).body as Record<string, unknown> | null;
}

/** Whether the failure is an HTTP `409 Conflict`. */
export function isFeedbackConflict(error: unknown): boolean {
  return toHttpApiError(error).status === 409;
}

/** Whether the failure is a handled feedback error (`400`/`403`/`409`). */
export function isFeedbackApiError(error: unknown): boolean {
  return HANDLED_STATUSES.includes(toHttpApiError(error).status);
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
 * Converts a handled HTTP failure (`400`/`403`/`409`) into a typed
 * `FeedbackConflictError`.
 *
 * @remarks
 * The class keeps its historical name for backwards compatibility, but now
 * carries the original `status` so callers can distinguish a conflict (`409`)
 * from a forbidden (`403`) or invalid (`400`) request.
 *
 * @param error - The original failure.
 * @returns A typed error, or `null` when the failure is not `400`/`403`/`409`.
 */
export function toFeedbackApiError(error: unknown): FeedbackConflictError | null {
  const status = toHttpApiError(error).status;
  if (!HANDLED_STATUSES.includes(status)) {
    return null;
  }

  const code = readFeedbackErrorCode(error);
  const message = code ? FEEDBACK_ERROR_MESSAGES[code] : defaultMessage(status);

  return new FeedbackConflictError(
    message,
    readExistingFeedbackId(error),
    code,
    readCurrentVersion(error) ?? undefined,
    status,
  );
}

/**
 * Converts an HTTP conflict into a typed `FeedbackConflictError`.
 *
 * @deprecated Use {@link toFeedbackApiError} to also handle `403`/`400`.
 * @param error - The original failure.
 * @returns A typed conflict error, or `null` when the failure is not a `409`.
 */
export function toFeedbackConflictError(error: unknown): FeedbackConflictError | null {
  if (!isFeedbackConflict(error)) {
    return null;
  }

  return toFeedbackApiError(error);
}
