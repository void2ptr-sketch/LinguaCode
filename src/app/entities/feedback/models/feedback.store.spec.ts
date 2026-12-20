import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackApiService } from '../api/feedback.service';
import { FeedbackStore } from './feedback.store';
import { FeedbackConflictError, type Feedback } from './feedback.types';

/** Minimal feedback fixture. */
const makeFeedback = (overrides: Partial<Feedback> = {}): Feedback =>
  ({
    id: 1,
    userId: 100,
    entityType: 'CARD',
    entityId: '42',
    feedbackType: 'OTHER',
    severity: 'MEDIUM',
    status: 'NEW',
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-01T10:00:00Z',
    ...overrides,
  }) as Feedback;

/** Builds an `HttpErrorResponse` with a JSON feedback error body. */
const makeError = (status: number, body: Record<string, unknown>): HttpErrorResponse =>
  new HttpErrorResponse({ status, statusText: 'Error', error: body, url: '/api/v1/feedback/1' });

describe('FeedbackStore', () => {
  let store: FeedbackStore;
  let api: {
    myFeedbacks: ReturnType<typeof vi.fn>;
    list: ReturnType<typeof vi.fn>;
    countPending: ReturnType<typeof vi.fn>;
    updateStatus: ReturnType<typeof vi.fn>;
    getById: ReturnType<typeof vi.fn>;
    listComments: ReturnType<typeof vi.fn>;
    addComment: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    api = {
      myFeedbacks: vi.fn().mockResolvedValue({ data: [], total: 0 }),
      list: vi.fn().mockResolvedValue({ data: [], total: 0 }),
      countPending: vi.fn().mockResolvedValue(0),
      updateStatus: vi.fn(),
      getById: vi.fn(),
      listComments: vi.fn().mockResolvedValue([]),
      addComment: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: FeedbackApiService, useValue: api }],
    });

    store = TestBed.inject(FeedbackStore);
  });

  it('loadMyFeedbacks keeps the legacy page-only call working', async () => {
    await store.loadMyFeedbacks(2, 50);

    expect(api.myFeedbacks).toHaveBeenCalledWith({ pageable: { page: 2, size: 50 } });
  });

  it('loadMyFeedbacks forwards array filters', async () => {
    await store.loadMyFeedbacks(1, 10, {
      status: ['NEW', 'UNDER_REVIEW'],
      severity: ['HIGH'],
      feedbackType: ['OTHER'],
      active: true,
    });

    expect(api.myFeedbacks).toHaveBeenCalledWith({
      pageable: { page: 1, size: 10 },
      status: ['NEW', 'UNDER_REVIEW'],
      severity: ['HIGH'],
      feedbackType: ['OTHER'],
      active: true,
    });
  });

  it('loadAllFeedbacks forwards array filters and sort', async () => {
    api.list.mockResolvedValue({ data: [makeFeedback()], total: 1 });

    await store.loadAllFeedbacks({
      pageable: { page: 0, size: 20 },
      status: ['NEW'],
      severity: ['HIGH', 'CRITICAL'],
      feedbackType: ['WRONG_TEXT'],
      sort: 'severity,DESC',
      userId: 7,
    });

    expect(api.list).toHaveBeenCalledWith({
      pageable: { page: 0, size: 20 },
      status: ['NEW'],
      severity: ['HIGH', 'CRITICAL'],
      feedbackType: ['WRONG_TEXT'],
      sort: 'severity,DESC',
      userId: 7,
    });
    expect(store.allFeedbacks()).toHaveLength(1);
  });

  it('refreshPendingCount loads the count from the API without arguments', async () => {
    api.countPending.mockResolvedValue(5);

    await store.refreshPendingCount();

    expect(api.countPending).toHaveBeenCalledWith();
    expect(store.pendingCount()).toBe(5);
  });

  it('refreshPendingCount keeps the previous value on failure', async () => {
    api.countPending.mockResolvedValueOnce(4);
    await store.refreshPendingCount();
    api.countPending.mockRejectedValueOnce(new Error('boom'));

    await store.refreshPendingCount();

    expect(store.pendingCount()).toBe(4);
  });

  it('updateStatus throws a typed 403 error and sets errorState', async () => {
    api.updateStatus.mockRejectedValue(
      makeError(403, { error: 'SELF_REVIEW_FORBIDDEN', message: 'forbidden' }),
    );

    await expect(store.updateStatus(1, 'RESOLVED')).rejects.toBeInstanceOf(FeedbackConflictError);
    expect(store.error()).toBe('Нельзя разобрать собственное обращение');
  });

  it('updateStatus throws a typed 400 error for a missing rejection reply', async () => {
    api.updateStatus.mockRejectedValue(
      makeError(400, { error: 'AUTHOR_REPLY_REQUIRED', message: 'required' }),
    );

    try {
      await store.updateStatus(1, 'REJECTED');
      expect.unreachable('updateStatus should reject');
    } catch (error) {
      expect(error).toBeInstanceOf(FeedbackConflictError);
      expect((error as FeedbackConflictError).status).toBe(400);
      expect((error as FeedbackConflictError).code).toBe('AUTHOR_REPLY_REQUIRED');
    }
  });

  it('updateStatus returns the updated feedback on success', async () => {
    const updated = makeFeedback({ status: 'RESOLVED' });
    api.updateStatus.mockResolvedValue(updated);

    await expect(store.updateStatus(1, 'RESOLVED')).resolves.toBe(updated);
  });

  // ── changeStatus with stale-version recovery ──

  it('changeStatus retries once with a fresh version after STALE_VERSION', async () => {
    const stale = makeError(409, {
      error: 'STALE_VERSION',
      currentVersion: 3,
      message: 'stale',
    });
    const updated = makeFeedback({ status: 'RESOLVED', version: 4 });
    api.updateStatus.mockRejectedValueOnce(stale).mockResolvedValueOnce(updated);
    api.getById.mockResolvedValue(makeFeedback({ version: 4 }));

    await expect(store.changeStatus(1, 'RESOLVED', undefined, 2)).resolves.toBe(updated);

    expect(api.getById).toHaveBeenCalledWith(1);
    expect(api.updateStatus).toHaveBeenNthCalledWith(1, 1, 'RESOLVED', undefined, 2);
    expect(api.updateStatus).toHaveBeenNthCalledWith(2, 1, 'RESOLVED', undefined, 4);
  });

  it('changeStatus propagates a second STALE_VERSION', async () => {
    const stale = makeError(409, {
      error: 'STALE_VERSION',
      currentVersion: 3,
      message: 'stale',
    });
    api.updateStatus.mockRejectedValueOnce(stale).mockRejectedValueOnce(stale);
    api.getById.mockResolvedValue(makeFeedback({ version: 4 }));

    await expect(store.changeStatus(1, 'RESOLVED', undefined, 2)).rejects.toBeInstanceOf(
      FeedbackConflictError,
    );
    expect(api.updateStatus).toHaveBeenCalledTimes(2);
    expect(store.error()).toBe(
      'Обращение изменилось в другой сессии. Проверьте данные и сохраните ещё раз',
    );
  });

  it('changeStatus replaces the cached feedback and refreshes the pending count', async () => {
    api.myFeedbacks.mockResolvedValue({ data: [makeFeedback({ status: 'NEW' })], total: 1 });
    await store.loadMyFeedbacks();
    const updated = makeFeedback({ status: 'RESOLVED' });
    api.updateStatus.mockResolvedValue(updated);
    api.countPending.mockResolvedValue(2);

    await store.changeStatus(1, 'RESOLVED');
    await Promise.resolve();

    expect(store.myFeedbacks()[0].status).toBe('RESOLVED');
    expect(store.pendingCount()).toBe(2);
  });

  // ── Comments cache ──

  it('loadCommentsFor caches the thread of a feedback', async () => {
    const comment = {
      id: 5,
      feedbackId: 1,
      authorId: 100,
      body: 'Уточнение',
      createdAt: '2026-01-01T10:00:00Z',
    };
    api.listComments.mockResolvedValue([comment]);

    await store.loadCommentsFor(1);

    expect(store.commentsFor(1)).toEqual([comment]);
    expect(store.isCommentsLoaded(1)).toBe(true);
  });

  it('addCommentTo appends the created comment to the cache', async () => {
    const created = {
      id: 6,
      feedbackId: 1,
      authorId: 100,
      body: 'Новое уточнение',
      createdAt: '2026-01-01T10:00:00Z',
    };
    api.addComment.mockResolvedValue(created);

    const result = await store.addCommentTo(1, 'Новое уточнение');

    expect(result).toBe(created);
    expect(store.commentsFor(1)).toEqual([created]);
  });

  it('addCommentTo surfaces an error and keeps the cache empty', async () => {
    api.addComment.mockRejectedValue({});

    const result = await store.addCommentTo(1, 'Текст');

    expect(result).toBeNull();
    expect(store.error()).toBe('Не удалось добавить уточнение');
    expect(store.commentsFor(1)).toEqual([]);
  });

  // ── Role-based filters / pagination / scope ──

  it('reload uses the my endpoint and stores the my total', async () => {
    api.myFeedbacks.mockResolvedValue({ data: [makeFeedback()], total: 3 });

    await store.reload();

    expect(api.myFeedbacks).toHaveBeenCalledWith({ pageable: { page: 0, size: 20 } });
    expect(store.total()).toBe(3);
    expect(store.currentFeedbacks()).toHaveLength(1);
  });

  it('setFilters resets the page to 0 and reloads the my list', async () => {
    await store.setPage(2, { reload: false });

    await store.setFilters({ status: ['NEW'], severity: ['HIGH'] });

    expect(store.page()).toBe(0);
    expect(api.myFeedbacks).toHaveBeenLastCalledWith({
      pageable: { page: 0, size: 20 },
      status: ['NEW'],
      severity: ['HIGH'],
    });
  });

  it('setSort resets the page and forwards the sort expression', async () => {
    await store.setScope('all', { reload: false });
    await store.setPage(3, { reload: false });

    await store.setSort('severity,DESC');

    expect(store.page()).toBe(0);
    expect(api.list).toHaveBeenLastCalledWith({
      pageable: { page: 0, size: 20 },
      sort: 'severity,DESC',
    });
  });

  it('setSize clamps the page size and resets the page', async () => {
    await store.setPage(4, { reload: false });

    await store.setSize(500, { reload: false });

    expect(store.size()).toBe(100);
    expect(store.page()).toBe(0);
  });

  it('setScope switches to the all endpoint and exposes its total', async () => {
    api.list.mockResolvedValue({ data: [makeFeedback()], total: 7 });

    await store.setScope('all');

    expect(api.list).toHaveBeenCalledWith({ pageable: { page: 0, size: 20 } });
    expect(store.scope()).toBe('all');
    expect(store.total()).toBe(7);
    expect(store.currentFeedbacks()).toHaveLength(1);
  });

  it('reload for my-content forwards filters, entityType, sort and page', async () => {
    await store.setScope('my-content', { reload: false });
    await store.setFilters({ status: ['NEW'], entityType: ['CARD'] }, { reload: false });
    await store.setSort('severity,DESC', { reload: false });
    await store.setPage(1, { reload: false });

    await store.reload();

    expect(api.list).toHaveBeenCalledWith({
      pageable: { page: 1, size: 20 },
      status: ['NEW'],
      entityType: 'CARD',
      sort: 'severity,DESC',
    });
  });

  it('resetFilters clears every filter and reloads', async () => {
    await store.setFilters(
      {
        status: ['NEW'],
        severity: ['HIGH'],
        feedbackType: ['OTHER'],
        entityType: ['CARD'],
        entityId: ['42'],
      },
      { reload: false },
    );

    await store.resetFilters();

    expect(store.filters()).toEqual({
      status: [],
      severity: [],
      feedbackType: [],
      entityType: [],
      entityId: [],
    });
    expect(api.myFeedbacks).toHaveBeenLastCalledWith({ pageable: { page: 0, size: 20 } });
  });
});
