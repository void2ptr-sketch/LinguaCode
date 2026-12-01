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
import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { defer } from 'rxjs';
import { map } from 'rxjs';

import { buildApiUrl, isApiRequest } from '../../../../shared/api/api-url';

import type { Feedback, FeedbackCreateRequest } from '../../models/feedback.types';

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

    return defer(() =>
      Promise.resolve({
        id: nextId++,
        userId: 100,
        entityType: body.entityType,
        entityId: body.entityId,
        feedbackType: body.feedbackType,
        severity: body.severity ?? 'LOW',
        description: body.description ?? '',
        suggestedFix: body.suggestedFix ?? '',
        status: 'NEW',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as Feedback),
    ).pipe(
      map((data) => {
        MOCK_FEEDBACKS.push(data);
        return makeCreatedResponse(data);
      }),
    );
  }

  // ── GET /feedback/:id — get by ID ──
  const getByIdMatch = req.url.match(/\/feedback\/(\d+)/);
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

    return defer(() => Promise.resolve([...MOCK_FEEDBACKS])).pipe(
      map((all) => {
        const start = page * size;
        const paginated = all.slice(start, start + size);
        return makeResponse({
          data: paginated,
          total: all.length,
        });
      }),
    );
  }

  // ── GET /feedback — list all ──
  if (req.method === 'GET' && req.url.endsWith(buildApiUrl('/feedback'))) {
    const params = new URLSearchParams(req.url.split('?')[1] ?? '');
    const page = parseInt(params.get('page') ?? '0', 10);
    const size = parseInt(params.get('size') ?? '20', 10);

    return defer(() => Promise.resolve([...MOCK_FEEDBACKS])).pipe(
      map((all) => {
        const start = page * size;
        const paginated = all.slice(start, start + size);
        return makeResponse({
          data: paginated,
          total: all.length,
        });
      }),
    );
  }

  // ── PATCH /feedback/:id — update status ──
  if (req.method === 'PATCH' && getByIdMatch) {
    const id = parseInt(getByIdMatch[1], 10);
    const body = req.body as { status: string; authorReply?: string };

    const feedback = MOCK_FEEDBACKS.find((fb) => fb.id === id);
    if (!feedback) {
      return next(req);
    }
    feedback.status = body.status as Feedback['status'];
    if (body.authorReply !== undefined) {
      feedback.authorReply = body.authorReply;
    }
    feedback.updatedAt = new Date().toISOString();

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
    return defer(() => Promise.resolve<readonly Feedback[]>([...MOCK_FEEDBACKS])).pipe(
      map((all: readonly Feedback[]) => {
        const count = all.filter(
          (fb) => fb.status === 'NEW' || fb.status === 'UNDER_REVIEW',
        ).length;
        return makeResponse({ data: count.toString() });
      }),
    );
  }

  // Пропускаем запрос дальше
  return next(req);
};
