/**
 * Mock interceptor for the cards API.
 *
 * @remarks
 * Intercepts HTTP requests to the cards API and returns data from
 * `ContentSeedRepository` instead of hitting a real backend.
 *
 * Active when `environment.useCardsApiMock` is `true`.
 *
 * Supported requests:
 * - GET /cards/difficulties — difficulty reference options (mock constants)
 * - POST /cards/search — search cards with filters
 * - GET /cards/{id} — fetch a single card by ID
 * - POST /cards/batch/retrieve — fetch multiple cards by IDs
 *
 * @example
 * ```typescript
 * // In environment.ts:
 * export const environment = {
 *   useCardsApiMock: true,
 *   // ...
 * };
 * ```
 */
import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { defer, of, switchMap } from 'rxjs';
import { map } from 'rxjs';

import { parseCardSearchCriteria } from './cards-api.params.utils';
import { buildApiUrl, isApiRequest } from '../../../../shared/api/api-url';
import { CardsCatalogMockHandler } from './cards-catalog.mock.handler';
import { CARD_DIFFICULTY_MOCK_OPTIONS } from './card-difficulty.mock';
import type { Card } from '../../model';
import type { BackendCardDto } from '../../model/card-backend-dto.types';
import type { ApiListResponse } from '../../../../shared/api/api.types';

/**
 * Checks whether the given URL is a cards search request.
 *
 * @param url - The request URL to check.
 * @returns `true` if the URL is an API request targeting `/cards/search`.
 */
const isCardsSearchRequest = (url: string): boolean =>
  isApiRequest(url) && url.includes('/cards/search');

/**
 * Extracts the card ID from an API URL.
 *
 * @param url - The request URL.
 * @returns The card ID, or `null` if the URL does not target a specific card.
 */
const extractCardId = (url: string): string | null => {
  const prefix = `${buildApiUrl('/cards/')}`;
  if (!url.includes(prefix)) {
    return null;
  }

  const id = url.slice(url.indexOf(prefix) + prefix.length).split(/[?#]/)[0];
  return id && id !== 'search' ? id : null;
};

/**
 * HTTP interceptor that mocks cards API responses for development.
 *
 * @remarks
 * Handles GET (search, getById), POST (search, batch) requests for the
 * cards endpoint. Delegates to `CardsCatalogMockHandler` for data operations.
 *
 * Algorithm:
 * 1. If the request is not GET or not an API request — pass through (`next`).
 * 2. If `POST /cards/search` — search cards by criteria.
 * 3. If `GET /cards/{id}` — fetch a single card by ID.
 * 4. If `POST /cards/batch` — fetch multiple cards by IDs.
 * 5. Otherwise — pass through (`next`).
 *
 * @param req - The outgoing HTTP request.
 * @param next - The next interceptor in the chain.
 * @returns The mocked response observable.
 */
export const cardsApiMockInterceptor: HttpInterceptorFn = (req, next) => {
  const handler = inject(CardsCatalogMockHandler);

  if (!isApiRequest(req.url)) {
    return next(req);
  }

  // GET /cards/difficulties — справочник уровней сложности (mock only)
  if (req.method === 'GET' && req.url.endsWith(buildApiUrl('/cards/difficulties'))) {
    return of(
      new HttpResponse({
        status: 200,
        body: {
          data: CARD_DIFFICULTY_MOCK_OPTIONS,
          total: CARD_DIFFICULTY_MOCK_OPTIONS.length,
        },
      }),
    );
  }

  // POST /cards/batch/retrieve — пакетное получение карточек
  if (req.method === 'POST' && req.url.endsWith(buildApiUrl('/cards/batch/retrieve'))) {
    const body = req.body as { ids?: readonly string[] };
    const ids = body?.ids ?? [];

    return defer(() => handler.getByIds(ids)).pipe(
      map(
        (data) =>
          new HttpResponse({ status: 200, body: { found: data, notFound: [] as string[] } }),
      ),
    );
  }

  // POST /cards — создание карточки
  if (req.method === 'POST' && req.url.endsWith(buildApiUrl('/cards'))) {
    // Convert BackendCardCreatePayload back to Card for the mock handler
    const payload = req.body as Record<string, unknown>;
    const card = {
      id: String(payload['id'] ?? crypto.randomUUID()),
      title: String(payload['title'] ?? ''),
      kind: String(payload['kind'] ?? 'SELECT').toLowerCase() as Card['kind'],
      appearance: { theme: 'default', fontSize: 'md' },
    } as Card;
    // Parse content JSON to extract kind-specific fields
    try {
      const content = JSON.parse(String(payload['dataJson'] ?? '{}'));
      Object.assign(card, content);
    } catch {
      // ignore parse errors
    }
    // Parse tags
    const c = card as Record<string, unknown>;
    try {
      c['tags'] = JSON.parse(String(payload['tags'] ?? '[]'));
    } catch {
      // ignore
    }
    // Metadata and hierarchy fields accepted by the real backend.
    if (payload['difficulty']) {
      c['difficulty'] = String(payload['difficulty']).toLowerCase();
    }
    if (payload['requiredTier'] !== undefined) {
      c['requiredTier'] = String(payload['requiredTier']);
    }
    if (payload['slug'] !== undefined) {
      c['slug'] = String(payload['slug']);
    }
    if (payload['published'] !== undefined) {
      c['published'] = Boolean(payload['published']);
    }
    for (const field of [
      'languagePairId',
      'courseId',
      'programId',
      'lessonId',
      'scenarioId',
    ] as const) {
      if (payload[field] !== undefined && payload[field] !== null) {
        c[field] = String(payload[field]);
      }
    }
    // Position inside the scenario (`card_order`)
    if (payload['order'] !== undefined) {
      c['order'] = Number(payload['order']);
    }
    // Author's idea — the mock backend stamps the idea timestamp only when set.
    if (payload['authoringIdea']) {
      c['authoringIdea'] = String(payload['authoringIdea']);
      c['ideaUpdatedAt'] = new Date().toISOString();
    }

    return defer(() => handler.create(card)).pipe(
      map((data) => new HttpResponse({ status: 201, body: { data } })),
    );
  }

  const cardId = extractCardId(req.url);

  // PUT /cards/{id} — обновление карточки
  if (req.method === 'PUT' && cardId) {
    // Convert BackendCardUpdatePayload back to Card for the mock handler
    const payload = req.body as Record<string, unknown>;
    // Fetch current card first, then apply updates
    return defer(() => handler.getById(cardId)).pipe(
      map((current: Card) => {
        const updated: Card = { ...current };
        const u = updated as Record<string, unknown>;
        if (payload['title'] !== undefined) {
          u['title'] = String(payload['title']);
        }
        if (payload['kind'] !== undefined) {
          u['kind'] = String(payload['kind']).toLowerCase();
        }
        if (payload['dataJson'] !== undefined) {
          try {
            const content = JSON.parse(String(payload['dataJson']));
            Object.assign(updated, content);
          } catch {
            // ignore
          }
        }
        if (payload['tags'] !== undefined) {
          try {
            u['tags'] = JSON.parse(String(payload['tags']));
          } catch {
            // ignore
          }
        }
        if (payload['difficulty'] !== undefined) {
          u['difficulty'] = String(payload['difficulty']).toLowerCase();
        }
        if (payload['requiredTier'] !== undefined) {
          u['requiredTier'] = String(payload['requiredTier']);
        }
        if (payload['slug'] !== undefined) {
          u['slug'] = String(payload['slug']);
        }
        if (payload['published'] !== undefined) {
          u['published'] = Boolean(payload['published']);
        }
        for (const field of [
          'languagePairId',
          'courseId',
          'programId',
          'lessonId',
          'scenarioId',
        ] as const) {
          if (payload[field] !== undefined && payload[field] !== null) {
            u[field] = String(payload[field]);
          }
        }
        if (payload['order'] !== undefined) {
          u['order'] = Number(payload['order']);
        }
        // Author's idea — stamp the idea timestamp only when it changed.
        if (payload['authoringIdea'] !== undefined) {
          const nextIdea = String(payload['authoringIdea']);
          if (nextIdea !== current.authoringIdea) {
            u['authoringIdea'] = nextIdea;
            u['ideaUpdatedAt'] = new Date().toISOString();
          }
        }
        return updated;
      }),
      switchMap((updated) => handler.update(cardId, updated)),
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  // DELETE /cards/{id} — удаление карточки
  if (req.method === 'DELETE' && cardId) {
    return defer(() => handler.delete(cardId)).pipe(
      map(() => new HttpResponse({ status: 200, body: { data: null } })),
    );
  }

  // GET /cards/search — поиск карточек
  if (req.method === 'GET' && isCardsSearchRequest(req.url)) {
    const criteria = parseCardSearchCriteria(req.params);

    return defer(() => handler.search(criteria)).pipe(
      map((page) => {
        // handler.search() returns CardSearchPage, but the service expects
        // ApiListResponse<BackendCardDto> with { data: BackendCardDto[], total }
        // Extract items (CardIndexEntry[]) and cast to BackendCardDto[] for the adapter
        const dtos = page.items as unknown as BackendCardDto[];
        return new HttpResponse<ApiListResponse<BackendCardDto>>({
          status: 200,
          body: { data: dtos, total: page.totalItems },
        });
      }),
    );
  }

  // GET /cards/{id} — получение карточки по ID
  if (req.method === 'GET' && cardId) {
    return defer(() => handler.getById(cardId)).pipe(
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  // Пропускаем запрос дальше
  return next(req);
};
