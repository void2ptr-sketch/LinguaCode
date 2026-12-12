import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LearningApiService } from '../api/learning-api.generated';
import type { LearningResult } from '../model';
import { LearningResultsStore } from '../model/learning-results.store';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { LearningResultRecorderService } from './learning-result-recorder.service';

const RESULT: LearningResult = {
  id: 'result-1',
  userId: 'user-1',
  cardId: 'card-1',
  scenarioId: 'scenario-1',
  correct: true,
  answeredAt: '2026-01-01T00:00:00.000Z',
};

describe('LearningResultRecorderService', () => {
  let service: LearningResultRecorderService;
  let addResult: ReturnType<typeof vi.fn>;
  let record: ReturnType<typeof vi.fn>;
  let warn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    addResult = vi.fn();
    record = vi.fn().mockResolvedValue(RESULT);
    warn = vi.fn();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        LearningResultRecorderService,
        { provide: LearningResultsStore, useValue: { addResult } },
        { provide: LearningApiService, useValue: { record } },
        {
          provide: AppLoggerService,
          useValue: { warn, error: vi.fn(), info: vi.fn(), debug: vi.fn() },
        },
      ],
    });

    service = TestBed.inject(LearningResultRecorderService);
  });

  it('always writes the result to the local store', () => {
    service.record(RESULT);

    expect(addResult).toHaveBeenCalledWith(RESULT);
  });

  it('syncs to the backend with the local id as idempotency key', () => {
    service.record(RESULT);

    expect(record).toHaveBeenCalledWith({ ...RESULT, clientResultId: 'result-1' });
  });

  it('keeps an explicit clientResultId', () => {
    service.record({ ...RESULT, clientResultId: 'explicit-key' });

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ clientResultId: 'explicit-key' }),
    );
  });

  it('logs backend errors without throwing', async () => {
    record.mockRejectedValueOnce(new Error('network'));

    expect(() => service.record(RESULT)).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();

    expect(warn).toHaveBeenCalledWith(
      'Learning: failed to sync result to backend',
      expect.any(Error),
    );
    expect(addResult).toHaveBeenCalled();
  });
});
