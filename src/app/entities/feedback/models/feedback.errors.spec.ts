import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  FEEDBACK_ERROR_MESSAGES,
  isFeedbackApiError,
  readCurrentVersion,
  readExistingFeedbackId,
  readFeedbackErrorCode,
  toFeedbackApiError,
  toFeedbackConflictError,
} from './feedback.errors';
import { FeedbackConflictError } from './feedback.types';

/** Builds an `HttpErrorResponse` with a JSON feedback error body. */
const makeError = (status: number, body: Record<string, unknown>): HttpErrorResponse =>
  new HttpErrorResponse({ status, statusText: 'Error', error: body, url: '/api/v1/feedback/1' });

describe('feedback errors', () => {
  it('parses 409 STALE_VERSION and exposes currentVersion', () => {
    const error = makeError(409, {
      error: 'STALE_VERSION',
      message: 'stale',
      currentVersion: 7,
    });

    const typed = toFeedbackApiError(error);

    expect(typed).toBeInstanceOf(FeedbackConflictError);
    expect(typed?.status).toBe(409);
    expect(typed?.code).toBe('STALE_VERSION');
    expect(typed?.currentVersion).toBe(7);
    expect(typed?.message).toBe(FEEDBACK_ERROR_MESSAGES.STALE_VERSION);
    expect(readCurrentVersion(error)).toBe(7);
  });

  it('parses 403 SELF_REVIEW_FORBIDDEN with status and code', () => {
    const typed = toFeedbackApiError(
      makeError(403, { error: 'SELF_REVIEW_FORBIDDEN', message: 'forbidden' }),
    );

    expect(typed).toBeInstanceOf(FeedbackConflictError);
    expect(typed?.status).toBe(403);
    expect(typed?.code).toBe('SELF_REVIEW_FORBIDDEN');
    expect(typed?.message).toBe(FEEDBACK_ERROR_MESSAGES.SELF_REVIEW_FORBIDDEN);
  });

  it('parses 403 FORBIDDEN_SCOPE', () => {
    const typed = toFeedbackApiError(
      makeError(403, { error: 'FORBIDDEN_SCOPE', message: 'scope' }),
    );

    expect(typed?.status).toBe(403);
    expect(typed?.code).toBe('FORBIDDEN_SCOPE');
  });

  it('parses 400 AUTHOR_REPLY_REQUIRED', () => {
    const typed = toFeedbackApiError(
      makeError(400, { error: 'AUTHOR_REPLY_REQUIRED', message: 'reply required' }),
    );

    expect(typed?.status).toBe(400);
    expect(typed?.code).toBe('AUTHOR_REPLY_REQUIRED');
    expect(typed?.message).toBe(FEEDBACK_ERROR_MESSAGES.AUTHOR_REPLY_REQUIRED);
  });

  it('falls back to a status-specific message for an unknown code', () => {
    const typed = toFeedbackApiError(makeError(403, { error: 'UNKNOWN_CODE', message: 'x' }));

    expect(typed?.status).toBe(403);
    expect(typed?.code).toBeNull();
    expect(typed?.message).toBe('Недостаточно прав для этого действия');
  });

  it('ignores statuses that carry no feedback contract', () => {
    const error = makeError(500, { message: 'boom' });

    expect(toFeedbackApiError(error)).toBeNull();
    expect(isFeedbackApiError(error)).toBe(false);
  });

  it('keeps toFeedbackConflictError limited to 409', () => {
    expect(
      toFeedbackConflictError(makeError(403, { error: 'SELF_REVIEW_FORBIDDEN', message: 'x' })),
    ).toBeNull();
    expect(
      toFeedbackConflictError(makeError(409, { error: 'FEEDBACK_CLOSED', message: 'x' }))?.code,
    ).toBe('FEEDBACK_CLOSED');
  });

  it('falls back to generic message for 400 without known code', () => {
    const typed = toFeedbackApiError(makeError(400, { message: 'bad request' }));

    expect(typed?.status).toBe(400);
    expect(typed?.code).toBeNull();
    expect(typed?.message).toBe('Некорректный запрос');
  });

  it('returns null for unknown error codes', () => {
    const error = makeError(409, { error: 'UNKNOWN_CODE', message: 'x' });

    expect(readFeedbackErrorCode(error)).toBeNull();
  });

  it('returns null when error body has no existingFeedbackId', () => {
    const error = makeError(409, { error: 'STALE_VERSION', message: 'x' });

    expect(readExistingFeedbackId(error)).toBeNull();
  });

  it('returns null when existingFeedbackId is not a number', () => {
    const error = makeError(409, { existingFeedbackId: 'not-a-number' });

    expect(readExistingFeedbackId(error)).toBeNull();
  });

  it('returns null when currentVersion is not a number', () => {
    const error = makeError(409, { currentVersion: 'not-a-number' });

    expect(readCurrentVersion(error)).toBeNull();
  });

  it('returns null for non-string error field', () => {
    const error = makeError(409, { error: 123 });

    expect(readFeedbackErrorCode(error)).toBeNull();
  });
});
