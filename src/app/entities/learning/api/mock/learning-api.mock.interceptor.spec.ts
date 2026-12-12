import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEARNING_RESULTS_STORAGE_KEY } from '../../model/learning-results.persistence';
import { LearningApiService } from '../learning-api.generated';
import { learningApiMockInterceptor } from './learning-api.mock.interceptor';

describe('learningApiMockInterceptor', () => {
  let service: LearningApiService;
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem(LEARNING_RESULTS_STORAGE_KEY);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        LearningApiService,
        provideHttpClient(withInterceptors([learningApiMockInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(LearningApiService);
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.removeItem(LEARNING_RESULTS_STORAGE_KEY);
    TestBed.resetTestingModule();
  });

  it('echoes the recorded result without writing to localStorage', async () => {
    const result = await service.record({
      cardId: '123',
      scenarioId: '456',
      correct: true,
      answeredAt: '2026-01-01T00:00:00.000Z',
      clientResultId: 'client-1',
      direction: 'known-to-learning',
      timeSpentMs: 500,
    });

    expect(result.id).toBe('client-1');
    expect(result.cardId).toBe('123');
    expect(result.scenarioId).toBe('456');
    expect(result.correct).toBe(true);
    expect(result.direction).toBe('known-to-learning');
    expect(result.timeSpentMs).toBe(500);
    expect(localStorage.getItem(LEARNING_RESULTS_STORAGE_KEY)).toBeNull();
  });

  it('passes non-learning requests through', () => {
    http.get('/api/cards').subscribe();

    const req = httpMock.expectOne('/api/cards');
    req.flush({ data: [] });

    expect(req.request.method).toBe('GET');
  });
});
