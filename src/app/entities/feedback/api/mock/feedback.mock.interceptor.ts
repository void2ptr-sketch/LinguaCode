/**
 * Mock interceptor for the feedback API.
 *
 * @remarks
 * Intercepts HTTP requests to the feedback API and returns mock data.
 * Used for development and testing when `environment.useFeedbackApiMock` is `true`.
 *
 * Supported requests:
 * - POST /feedback — create feedback
 * - GET /feedback/:id — get feedback by ID
 * - GET /feedback/my — get user's feedbacks
 * - GET /feedback — list all feedbacks (with filters)
 * - PATCH /feedback/:id — update feedback status
 * - GET /feedback/types — list feedback types
 * - GET /feedback/statuses — list feedback statuses
 * - GET /feedback/severities — list feedback severities
 * - GET /feedback/count — count pending feedbacks
 */
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { defer, map, of, throwError } from 'rxjs';

import { buildApiUrl, isApiRequest } from '../../../../shared/api/api-url';

import type { Feedback, FeedbackComment, FeedbackCreateRequest } from '../../models/feedback.types';

/** Current mock user ID (matches the seeded feedbacks). */
const MOCK_USER_ID = 100;

/** Mock clarifications storage. */
const MOCK_COMMENTS: FeedbackComment[] = [];

/** Statuses that count as "active". */
const ACTIVE_STATUSES: readonly Feedback['status'][] = ['NEW', 'UNDER_REVIEW'];

/** Allowed status transitions for the mock. */
const ALLOWED_TRANSITIONS: Readonly<Record<Feedback['status'], readonly Feedback['status'][]>> = {
  NEW: ['UNDER_REVIEW', 'RESOLVED', 'REJECTED'],
  UNDER_REVIEW: ['NEW', 'RESOLVED', 'REJECTED'],
  RESOLVED: [],
  REJECTED: [],
};

// ── Mock data ──

const MOCK_FEEDBACKS: Feedback[] = [
  {
    id: 1,
    userId: 100,
    entityType: 'COURSE',
    entityId: '42',
    feedbackType: 'WRONG_TEXT',
    severity: 'HIGH',
    description: "Пиньинь 'nǐ hǎo' написана с ошибкой",
    suggestedFix: 'nǐ hǎo → nǐ hǎo',
    status: 'RESOLVED',
    resolvedBy: 200,
    resolvedAt: '2026-11-28T10:00:00Z',
    contentAuthorId: 200,
    authorReply: 'Исправлено, спасибо!',
    entityName: 'HSK1-Basics',
    createdAt: '2026-11-26T10:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
  },
  {
    id: 2,
    userId: 100,
    entityType: 'SCENARIO',
    entityId: '87',
    feedbackType: 'NEEDS_EXAMPLE',
    severity: 'MEDIUM',
    description: 'Добавьте пример употребления для 吃',
    suggestedFix: '',
    status: 'UNDER_REVIEW',
    contentAuthorId: 201,
    entityName: 'Еда',
    createdAt: '2026-11-25T10:00:00Z',
    updatedAt: '2026-11-25T10:00:00Z',
  },
  {
    id: 3,
    userId: 101,
    entityType: 'APP',
    entityId: null,
    feedbackType: 'OTHER',
    severity: 'LOW',
    description: 'Улучшить навигацию в конструкторе',
    status: 'NEW',
    createdAt: '2026-11-24T10:00:00Z',
    updatedAt: '2026-11-24T10:00:00Z',
  },
  {
    id: 4,
    userId: 102,
    entityType: 'COURSE',
    entityId: '42',
    feedbackType: 'TOO_DIFFICULT',
    severity: 'MEDIUM',
    description: 'Карточки слишком сложные для HSK1',
    suggestedFix: '',
    status: 'REJECTED',
    resolvedBy: 200,
    resolvedAt: '2026-11-27T10:00:00Z',
    contentAuthorId: 200,
    authorReply: 'Это намеренно — карточки для продвинутого уровня',
    entityName: 'HSK1-Basics',
    createdAt: '2026-11-23T10:00:00Z',
    updatedAt: '2026-11-27T10:00:00Z',
  },
  {
    id: 5,
    userId: 103,
    entityType: 'LESSON',
    entityId: '15',
    feedbackType: 'NEEDS_CODE',
    severity: 'LOW',
    description: 'Добавьте пиньинь с тоном для 了',
    suggestedFix: 'le → le (neutral), le2 (second)',
    status: 'NEW',
    contentAuthorId: 202,
    entityName: 'Урок 1',
    createdAt: '2026-11-22T10:00:00Z',
    updatedAt: '2026-11-22T10:00:00Z',
  },
];

let nextId = 100;
let nextCommentId = 1;

/** Mock role used by the list/count endpoints (the panel acts as an admin). */
const MOCK_ROLE: 'USER' | 'AUTHOR' | 'ADMIN' = 'ADMIN';

/** Severity order used by the mock `sort=severity` implementation. */
const SEVERITY_RANK: Readonly<Record<Feedback['severity'], number>> = {
  LOW: 0,
  MEDIUM: 1,
  HIGH: 2,
  CRITICAL: 3,
};

/** Status order used by the mock `sort=status` implementation. */
const STATUS_RANK: Readonly<Record<Feedback['status'], number>> = {
  NEW: 0,
  UNDER_REVIEW: 1,
  RESOLVED: 2,
  REJECTED: 3,
};

/**
 * Reads a multi-value query parameter.
 *
 * @remarks
 * Accepts both repeated parameters (`?status=NEW&status=RESOLVED`) and CSV
 * (`?status=NEW,RESOLVED`), matching the backend contract.
 */
const readMulti = (params: URLSearchParams, name: string): string[] => {
  const values = params.getAll(name).flatMap((value) => value.split(','));
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
};

/** Sorts mock feedbacks by the requested `property,direction` expression. */
const sortFeedbacks = (items: readonly Feedback[], sort?: string): Feedback[] => {
  const [property = 'createdAt', direction = 'DESC'] = (sort ?? '').split(',');
  const sign = direction.trim().toUpperCase() === 'ASC' ? 1 : -1;

  const rank = (fb: Feedback): number | string => {
    switch (property.trim()) {
      case 'updatedAt':
        return fb.updatedAt;
      case 'severity':
        return SEVERITY_RANK[fb.severity];
      case 'status':
        return STATUS_RANK[fb.status];
      default:
        return fb.createdAt;
    }
  };

  return [...items].sort((a, b) => {
    const left = rank(a);
    const right = rank(b);
    if (left < right) return -1 * sign;
    if (left > right) return 1 * sign;
    return b.id - a.id;
  });
};

/** Builds an HTTP error response with a JSON error body. */
const apiError = (status: number, body: Record<string, unknown>, url: string): HttpErrorResponse =>
  new HttpErrorResponse({ status, statusText: 'Error', error: body, url });

/** Normalizes a numeric/undefined entity ID to the frontend string form. */
const normalizeEntityId = (value: unknown): string | null =>
  value !== undefined && value !== null && value !== '' ? String(value) : null;

/**
 * Generates a mock response for a feedback operation.
 */
const makeResponse = <T>(data: T): HttpResponse<{ data: T }> =>
  new HttpResponse({ status: 200, body: { data } });

const makeCreatedResponse = <T>(data: T): HttpResponse<{ data: T }> =>
  new HttpResponse({ status: 201, body: { data } });

/**
 * HTTP interceptor that mocks feedback API responses for development.
 *
 * @param req - The outgoing HTTP request.
 * @param next - The next interceptor in the chain.
 * @returns The mocked response observable.
 */
export const feedbackApiMockInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url)) {
    return next(req);
  }

  // ── POST /feedback — create ──
  if (req.method === 'POST' && req.url.endsWith(buildApiUrl('/feedback'))) {
    const body = req.body as FeedbackCreateRequest;
    const entityId = normalizeEntityId(body.entityId);

    // Enforce one active feedback per target (the same rule as the backend).
    const existing = MOCK_FEEDBACKS.find(
      (fb) =>
        fb.userId === MOCK_USER_ID &&
        ACTIVE_STATUSES.includes(fb.status) &&
        fb.entityType === body.entityType &&
        (body.entityType === 'APP'
          ? fb.feedbackType === body.feedbackType
          : fb.entityId === entityId),
    );

    if (existing) {
      return throwError(() =>
        apiError(
          409,
          {
            error: 'ACTIVE_FEEDBACK_EXISTS',
            message: 'У пользователя уже есть активное обращение по этой сущности',
            existingFeedbackId: existing.id,
          },
          req.url,
        ),
      );
    }

    return defer(() =>
      Promise.resolve({
        id: nextId++,
        userId: MOCK_USER_ID,
        entityType: body.entityType,
        entityId,
        feedbackType: body.feedbackType,
        severity: body.severity ?? 'LOW',
        description: body.description ?? '',
        suggestedFix: body.suggestedFix ?? '',
        status: 'NEW',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: 1,
      } as Feedback),
    ).pipe(
      map((data) => {
        MOCK_FEEDBACKS.push(data);
        return makeCreatedResponse(data);
      }),
    );
  }

  const getByIdMatch = req.url.match(/\/feedback\/(\d+)/);

  // ── GET /feedback/active — current user's active feedback ──
  if (req.method === 'GET' && req.url.includes(buildApiUrl('/feedback/active'))) {
    const params = new URLSearchParams(req.url.split('?')[1] ?? '');
    const entityType = params.get('entityType') ?? '';
    const entityId = normalizeEntityId(params.get('entityId'));
    const feedbackType = params.get('feedbackType');

    const active = MOCK_FEEDBACKS.find(
      (fb) =>
        fb.userId === MOCK_USER_ID &&
        ACTIVE_STATUSES.includes(fb.status) &&
        fb.entityType === entityType &&
        (entityType === 'APP'
          ? feedbackType === null || fb.feedbackType === feedbackType
          : fb.entityId === entityId),
    );

    if (!active) {
      return of(new HttpResponse({ status: 204, body: null }));
    }

    return defer(() => Promise.resolve(active)).pipe(map((data) => makeResponse(data)));
  }

  // ── GET /feedback/:id/comments — list clarifications ──
  if (req.method === 'GET' && /\/feedback\/\d+\/comments$/.test(req.url.split('?')[0])) {
    const id = parseInt(getByIdMatch![1], 10);
    const feedback = MOCK_FEEDBACKS.find((fb) => fb.id === id);

    if (!feedback) {
      return throwError(() => apiError(404, { message: 'Обращение не найдено' }, req.url));
    }
    if (!ACTIVE_STATUSES.includes(feedback.status)) {
      return throwError(() =>
        apiError(409, { error: 'FEEDBACK_CLOSED', message: 'Обращение закрыто' }, req.url),
      );
    }

    const comments = MOCK_COMMENTS.filter((comment) => comment.feedbackId === id);
    return defer(() => Promise.resolve(comments)).pipe(
      map((items) => makeResponse({ data: items, total: items.length })),
    );
  }

  // ── POST /feedback/:id/comments — add clarification ──
  if (req.method === 'POST' && /\/feedback\/\d+\/comments$/.test(req.url.split('?')[0])) {
    const id = parseInt(getByIdMatch![1], 10);
    const body = req.body as { body: string };
    const feedback = MOCK_FEEDBACKS.find((fb) => fb.id === id);

    if (!feedback) {
      return throwError(() => apiError(404, { message: 'Обращение не найдено' }, req.url));
    }
    if (!ACTIVE_STATUSES.includes(feedback.status)) {
      return throwError(() =>
        apiError(
          409,
          { error: 'FEEDBACK_CLOSED', message: 'Нельзя уточнить закрытое обращение' },
          req.url,
        ),
      );
    }

    const comment: FeedbackComment = {
      id: nextCommentId++,
      feedbackId: id,
      authorId: MOCK_USER_ID,
      body: body.body,
      createdAt: new Date().toISOString(),
    };
    MOCK_COMMENTS.push(comment);

    return defer(() => Promise.resolve(comment)).pipe(map((data) => makeCreatedResponse(data)));
  }

  // ── PUT /feedback/:id — update content (author, NEW only) ──
  if (req.method === 'PUT' && getByIdMatch) {
    const id = parseInt(getByIdMatch[1], 10);
    const body = req.body as {
      feedbackType?: Feedback['feedbackType'];
      severity?: Feedback['severity'];
      description?: string;
      suggestedFix?: string;
      version?: number;
    };
    const feedback = MOCK_FEEDBACKS.find((fb) => fb.id === id);

    if (!feedback) {
      return throwError(() => apiError(404, { message: 'Обращение не найдено' }, req.url));
    }
    if (feedback.userId !== MOCK_USER_ID) {
      return throwError(() => apiError(403, { message: 'Нет доступа' }, req.url));
    }
    if (feedback.status !== 'NEW') {
      return throwError(() =>
        apiError(
          409,
          {
            error: 'FEEDBACK_NOT_EDITABLE',
            message: 'Обращение можно редактировать только в статусе NEW',
            status: feedback.status,
            currentVersion: feedback.version,
          },
          req.url,
        ),
      );
    }
    // Optimistic locking: mimic the backend's `STALE_VERSION` conflict.
    if (body.version !== undefined && body.version !== feedback.version) {
      return throwError(() =>
        apiError(
          409,
          {
            error: 'STALE_VERSION',
            message: 'Feedback was modified by another request; reload and retry',
            currentVersion: feedback.version,
          },
          req.url,
        ),
      );
    }

    if (body.feedbackType !== undefined) feedback.feedbackType = body.feedbackType;
    if (body.severity !== undefined) feedback.severity = body.severity;
    if (body.description !== undefined) feedback.description = body.description;
    if (body.suggestedFix !== undefined) feedback.suggestedFix = body.suggestedFix;
    feedback.updatedAt = new Date().toISOString();
    feedback.version = (feedback.version ?? 1) + 1;

    return defer(() => Promise.resolve(feedback)).pipe(map((data) => makeResponse(data)));
  }

  // ── GET /feedback/:id — get by ID ──
  if (req.method === 'GET' && getByIdMatch) {
    const id = parseInt(getByIdMatch[1], 10);
    const feedback = MOCK_FEEDBACKS.find((fb) => fb.id === id);

    if (!feedback) {
      return next(req);
    }

    return defer(() => Promise.resolve(feedback)).pipe(map((data) => makeResponse(data)));
  }

  // ── GET /feedback/my — my feedbacks ──
  if (req.method === 'GET' && req.url.includes(buildApiUrl('/feedback/my'))) {
    const params = new URLSearchParams(req.url.split('?')[1] ?? '');
    const page = parseInt(params.get('page') ?? '0', 10);
    const size = parseInt(params.get('size') ?? '20', 10);
    const entityType = params.get('entityType');
    const entityId = normalizeEntityId(params.get('entityId'));
    const activeOnly = params.get('active') === 'true';
    const statuses = readMulti(params, 'status');
    const severities = readMulti(params, 'severity');
    const types = readMulti(params, 'feedbackType');

    let items = MOCK_FEEDBACKS.filter((fb) => fb.userId === MOCK_USER_ID);
    if (entityType) items = items.filter((fb) => fb.entityType === entityType);
    if (entityId) items = items.filter((fb) => fb.entityId === entityId);
    if (activeOnly) items = items.filter((fb) => ACTIVE_STATUSES.includes(fb.status));
    if (statuses.length) items = items.filter((fb) => statuses.includes(fb.status));
    if (severities.length) items = items.filter((fb) => severities.includes(fb.severity));
    if (types.length) items = items.filter((fb) => types.includes(fb.feedbackType));

    items = sortFeedbacks(items, params.get('sort') ?? undefined);
    const start = page * size;

    return defer(() => Promise.resolve(items.slice(start, start + size))).pipe(
      map((paginated) => makeResponse({ data: paginated, total: items.length })),
    );
  }

  // ── GET /feedback — list all ──
  if (req.method === 'GET' && req.url.endsWith(buildApiUrl('/feedback'))) {
    const params = new URLSearchParams(req.url.split('?')[1] ?? '');
    const page = parseInt(params.get('page') ?? '0', 10);
    const size = parseInt(params.get('size') ?? '20', 10);
    const entityType = params.get('entityType');
    const entityId = normalizeEntityId(params.get('entityId'));
    const statuses = readMulti(params, 'status');
    const severities = readMulti(params, 'severity');
    const types = readMulti(params, 'feedbackType');
    const userIdRaw = params.get('userId');

    let items = [...MOCK_FEEDBACKS];
    if (statuses.length) items = items.filter((fb) => statuses.includes(fb.status));
    if (severities.length) items = items.filter((fb) => severities.includes(fb.severity));
    if (types.length) items = items.filter((fb) => types.includes(fb.feedbackType));
    if (entityType) items = items.filter((fb) => fb.entityType === entityType);
    if (entityId) items = items.filter((fb) => fb.entityId === entityId);
    // The backend honours `userId` for administrators only.
    if (MOCK_ROLE === 'ADMIN' && userIdRaw) {
      const userId = parseInt(userIdRaw, 10);
      items = items.filter((fb) => fb.userId === userId);
    }
    items = sortFeedbacks(items, params.get('sort') ?? undefined);

    const start = page * size;

    return defer(() => Promise.resolve(items.slice(start, start + size))).pipe(
      map((paginated) => makeResponse({ data: paginated, total: items.length })),
    );
  }

  // ── PATCH /feedback/:id — update status ──
  if (req.method === 'PATCH' && getByIdMatch) {
    const id = parseInt(getByIdMatch[1], 10);
    const body = req.body as {
      status: Feedback['status'];
      authorReply?: string;
      version?: number;
    };
    const feedback = MOCK_FEEDBACKS.find((fb) => fb.id === id);

    if (!feedback) {
      return throwError(() => apiError(404, { message: 'Обращение не найдено' }, req.url));
    }

    // Optimistic locking: when a version is supplied it must match.
    if (body.version !== undefined && body.version !== feedback.version) {
      return throwError(() =>
        apiError(
          409,
          {
            error: 'STALE_VERSION',
            message: 'Обращение изменено другим запросом; перезагрузите и повторите',
            currentVersion: feedback.version,
          },
          req.url,
        ),
      );
    }

    // Separation of duties: nobody may review their own feedback.
    if (feedback.userId === MOCK_USER_ID) {
      return throwError(() =>
        apiError(
          403,
          { error: 'SELF_REVIEW_FORBIDDEN', message: 'Нельзя разобрать собственное обращение' },
          req.url,
        ),
      );
    }

    // Terminal feedbacks are read-only.
    if (!ACTIVE_STATUSES.includes(feedback.status)) {
      return throwError(() =>
        apiError(409, { error: 'FEEDBACK_CLOSED', message: 'Обращение закрыто' }, req.url),
      );
    }

    if (!ALLOWED_TRANSITIONS[feedback.status].includes(body.status)) {
      return throwError(() =>
        apiError(
          409,
          {
            error: 'INVALID_STATUS_TRANSITION',
            message: `Переход ${feedback.status} → ${body.status} запрещён`,
            from: feedback.status,
            to: body.status,
          },
          req.url,
        ),
      );
    }
    if (body.status === 'REJECTED' && !body.authorReply?.trim()) {
      return throwError(() =>
        apiError(
          400,
          { error: 'AUTHOR_REPLY_REQUIRED', message: 'Для отклонения нужен ответ автора' },
          req.url,
        ),
      );
    }
    if (body.authorReply !== undefined && body.authorReply.length > 1000) {
      return throwError(() =>
        apiError(400, { message: 'Ответ не должен превышать 1000 символов' }, req.url),
      );
    }

    feedback.status = body.status;
    if (body.authorReply !== undefined) {
      feedback.authorReply = body.authorReply;
    }
    if (body.status === 'RESOLVED' || body.status === 'REJECTED') {
      feedback.resolvedBy = MOCK_USER_ID;
      feedback.resolvedAt = new Date().toISOString();
    } else if (body.status === 'NEW') {
      feedback.resolvedBy = undefined;
      feedback.resolvedAt = undefined;
    }
    feedback.updatedAt = new Date().toISOString();
    feedback.version = (feedback.version ?? 1) + 1;

    return defer(() => Promise.resolve(feedback)).pipe(map((data) => makeResponse(data)));
  }

  // ── GET /feedback/types ──
  if (req.method === 'GET' && req.url.endsWith(buildApiUrl('/feedback/types'))) {
    const types = [
      { code: 'WRONG_TEXT', label: 'Неправильный текст' },
      { code: 'TOO_DIFFICULT', label: 'Слишком сложно' },
      { code: 'NEEDS_EXAMPLE', label: 'Нужен пример' },
      { code: 'NEEDS_CODE', label: 'Нужен пиньинь/код' },
      { code: 'OTHER', label: 'Другое' },
    ];
    // ReferenceOptionDtoList wrapper: { data: ReferenceOptionDto[], total: number }
    return defer(() => Promise.resolve(types)).pipe(
      map((items) => makeResponse({ data: items, total: items.length })),
    );
  }

  // ── GET /feedback/statuses ──
  if (req.method === 'GET' && req.url.endsWith(buildApiUrl('/feedback/statuses'))) {
    const statuses = [
      { code: 'NEW', label: 'Новый' },
      { code: 'UNDER_REVIEW', label: 'На рассмотрении' },
      { code: 'RESOLVED', label: 'Решён' },
      { code: 'REJECTED', label: 'Отклонён' },
    ];
    return defer(() => Promise.resolve(statuses)).pipe(
      map((items) => makeResponse({ data: items, total: items.length })),
    );
  }

  // ── GET /feedback/severities ──
  if (req.method === 'GET' && req.url.endsWith(buildApiUrl('/feedback/severities'))) {
    const severities = [
      { code: 'LOW', label: 'Низкий' },
      { code: 'MEDIUM', label: 'Средний' },
      { code: 'HIGH', label: 'Высокий' },
      { code: 'CRITICAL', label: 'Критический' },
    ];
    return defer(() => Promise.resolve(severities)).pipe(
      map((items) => makeResponse({ data: items, total: items.length })),
    );
  }

  // ── GET /feedback/count — count pending ──
  if (req.method === 'GET' && req.url.includes(buildApiUrl('/feedback/count'))) {
    const params = new URLSearchParams(req.url.split('?')[1] ?? '');
    const contentAuthorIdRaw = params.get('contentAuthorId');

    return defer(() => Promise.resolve<readonly Feedback[]>([...MOCK_FEEDBACKS])).pipe(
      map((all: readonly Feedback[]) => {
        let items = all.filter((fb) => ACTIVE_STATUSES.includes(fb.status));
        // The backend honours `contentAuthorId` for administrators only.
        if (MOCK_ROLE === 'ADMIN' && contentAuthorIdRaw) {
          const contentAuthorId = parseInt(contentAuthorIdRaw, 10);
          items = items.filter((fb) => fb.contentAuthorId === contentAuthorId);
        }
        return makeResponse({ data: items.length.toString() });
      }),
    );
  }

  // Пропускаем запрос дальше
  return next(req);
};
