import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { defer } from 'rxjs';
import { map } from 'rxjs';

import { parseScenarioSearchCriteria } from './scenarios-api.params.utils';
import { buildApiUrl, isApiRequest } from '../../../../shared/api/api-url';
import { ScenariosCatalogMockHandler } from './scenarios-catalog.mock.handler';

import type { Scenario } from '../../model';
import type { ScenarioWritePayload } from '../scenarios-api.service';

/**
 * Checks whether the given URL is a scenarios search request.
 *
 * @param url - The request URL to check.
 * @returns `true` if the URL is an API request targeting `/scenarios/search`.
 */
const isScenariosSearchRequest = (url: string): boolean =>
  isApiRequest(url) && url.includes('/scenarios/search');

/**
 * Extracts the scenario ID from an API URL.
 *
 * @param url - The request URL.
 * @returns The scenario ID, or `null` if the URL does not target a specific scenario.
 */
const extractScenarioId = (url: string): string | null => {
  const prefix = `${buildApiUrl('/scenarios/')}`;
  if (!url.includes(prefix)) {
    return null;
  }

  const rest = url.slice(url.indexOf(prefix) + prefix.length).split(/[?#]/)[0];
  if (!rest || rest === 'search') {
    return null;
  }

  if (rest.startsWith('by-card/') || rest.startsWith('by-lesson/') || rest.includes('/cards')) {
    return null;
  }

  return rest;
};

/** Parsed `/scenarios/{scenarioId}/cards[/{cardId}]` request. */
type ScenarioCardsRequest = {
  scenarioId: string;
  cardId?: string;
};

/**
 * Parses a scenario-card URL.
 *
 * @param url - The request URL.
 * @returns The scenario and card IDs, or `null` when the URL is not a
 *   scenario-card endpoint.
 */
const parseScenarioCardsRequest = (url: string): ScenarioCardsRequest | null => {
  const prefix = `${buildApiUrl('/scenarios/')}`;
  if (!url.includes(prefix)) {
    return null;
  }

  const rest = url.slice(url.indexOf(prefix) + prefix.length).split(/[?#]/)[0];
  const parts = rest.split('/');
  if (parts.length < 2 || parts[1] !== 'cards') {
    return null;
  }

  return {
    scenarioId: parts[0],
    cardId: parts[2],
  };
};

/**
 * Extracts the card ID from a "scenarios by card" URL.
 *
 * @param url - The request URL.
 * @returns The card ID, or `null` if the URL does not target a card.
 */
const extractCardIdFromScenarioUsage = (url: string): string | null => {
  const marker = `${buildApiUrl('/scenarios/by-card/')}`;
  if (!url.includes(marker)) {
    return null;
  }

  return url.slice(url.indexOf(marker) + marker.length).split(/[?#]/)[0] || null;
};

/**
 * HTTP interceptor that mocks scenarios API responses for development.
 *
 * @remarks
 * Handles GET (search, getById, by-card), POST (create), PUT (update),
 * and DELETE requests for the scenarios endpoint. Delegates to
 * `ScenariosCatalogMockHandler` for data operations.
 *
 * @param req - The outgoing HTTP request.
 * @param next - The next interceptor in the chain.
 * @returns The mocked response observable.
 */
export const scenariosApiMockInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url)) {
    return next(req);
  }

  const handler = inject(ScenariosCatalogMockHandler);

  if (req.method === 'GET' && isScenariosSearchRequest(req.url)) {
    const criteria = parseScenarioSearchCriteria(req.params);

    return defer(() => handler.search(criteria)).pipe(
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  // GET /scenarios — list scenarios (no query filter)
  if (req.method === 'GET' && req.url.endsWith(buildApiUrl('/scenarios'))) {
    const criteria = parseScenarioSearchCriteria(req.params);

    return defer(() => handler.search(criteria)).pipe(
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  const scenarioCardsRequest = parseScenarioCardsRequest(req.url);
  if (scenarioCardsRequest) {
    const { scenarioId: targetScenarioId, cardId } = scenarioCardsRequest;

    if (req.method === 'POST' && !cardId) {
      const body = req.body as { cardId?: number; order?: number };
      return defer(() =>
        handler.addCard(targetScenarioId, String(body?.cardId ?? ''), body?.order),
      ).pipe(map((data) => new HttpResponse({ status: 200, body: { data } })));
    }

    if (req.method === 'DELETE' && cardId) {
      return defer(() => handler.removeCard(targetScenarioId, cardId)).pipe(
        map((data) => new HttpResponse({ status: 200, body: { data } })),
      );
    }

    if (req.method === 'PATCH' && cardId) {
      const body = req.body as { order?: number };
      return defer(() => handler.moveCard(targetScenarioId, cardId, Number(body?.order ?? 1))).pipe(
        map((data) => new HttpResponse({ status: 200, body: { data } })),
      );
    }
  }

  const usageCardId = extractCardIdFromScenarioUsage(req.url);
  if (req.method === 'GET' && usageCardId) {
    return defer(() => handler.findUsingCard(usageCardId)).pipe(
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  const lessonMarker = `${buildApiUrl('/scenarios/by-lesson/')}`;
  if (req.method === 'GET' && req.url.includes(lessonMarker)) {
    const lessonId =
      req.url.slice(req.url.indexOf(lessonMarker) + lessonMarker.length).split(/[?#]/)[0] ?? '';

    return defer(() => handler.getByLessonId(lessonId)).pipe(
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  const scenarioId = extractScenarioId(req.url);
  if (req.method === 'GET' && scenarioId) {
    return defer(() => handler.getById(scenarioId)).pipe(
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  if (req.method === 'POST' && req.url.endsWith(buildApiUrl('/scenarios'))) {
    // Convert backend field names back to frontend format for the mock handler
    const raw = req.body as Record<string, unknown>;
    const payload: ScenarioWritePayload = {
      title: String(raw['title'] ?? ''),
      description: String(raw['scenarioDescription'] ?? ''),
      cardSource:
        typeof raw['cardSource'] === 'string'
          ? JSON.parse(raw['cardSource'] as string)
          : (raw['cardSource'] as ScenarioWritePayload['cardSource']),
      published: Boolean(raw['published'] ?? false),
      authoringIdea: raw['authoringIdea'] as string | undefined,
    };

    return defer(() => handler.create(payload)).pipe(
      map((data) => new HttpResponse({ status: 201, body: { data } })),
    );
  }

  if (req.method === 'PUT' && scenarioId) {
    // Convert backend field names back to frontend format for the mock handler
    const raw = req.body as Record<string, unknown>;
    const payload: ScenarioWritePayload = {
      title: String(raw['title'] ?? ''),
      description: String(raw['scenarioDescription'] ?? ''),
      cardSource:
        typeof raw['cardSource'] === 'string'
          ? JSON.parse(raw['cardSource'] as string)
          : (raw['cardSource'] as ScenarioWritePayload['cardSource']),
      published: Boolean(raw['published'] ?? false),
      order: raw['order'] != null ? Number(raw['order']) : undefined,
      languagePairId: raw['languagePairId'] != null ? Number(raw['languagePairId']) : undefined,
      courseId: raw['courseId'] != null ? Number(raw['courseId']) : undefined,
      programId: raw['programId'] != null ? Number(raw['programId']) : undefined,
      lessonId: raw['lessonId'] != null ? Number(raw['lessonId']) : undefined,
      requiredTier: (raw['requiredTier'] as ScenarioWritePayload['requiredTier']) ?? 'FREE',
      authoringIdea: raw['authoringIdea'] as string | undefined,
    };

    return defer(() => handler.update(scenarioId, payload)).pipe(
      map((data) => new HttpResponse({ status: 200, body: { data } })),
    );
  }

  if (req.method === 'DELETE' && scenarioId) {
    return defer(() => handler.delete(scenarioId)).pipe(
      map(() => new HttpResponse({ status: 200, body: { data: null } })),
    );
  }

  // POST /scenarios/batch/retrieve — batch get by IDs
  if (req.method === 'POST' && req.url.endsWith(buildApiUrl('/scenarios/batch/retrieve'))) {
    const body = req.body as { ids: string[] };
    const ids = Array.from(body.ids ?? []);

    return defer(() =>
      Promise.all(
        ids.map((id) =>
          handler
            .getById(id)
            .then((s) => s as Scenario)
            .catch(() => null),
        ),
      ),
    ).pipe(map((data) => new HttpResponse({ status: 200, body: { data: data.filter(Boolean) } })));
  }

  return next(req);
};
