import { Injectable, inject } from '@angular/core';
import { LearningApiService } from '../api/learning-api.generated';
import type { LearningResult } from '../model';
import { LearningResultsStore } from '../model/learning-results.store';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';

/**
 * Records a learning answer locally and mirrors it to the backend.
 *
 * @remarks
 * The local `LearningResultsStore` (localStorage) is the source of truth and
 * always receives the result first, so progress tracking works offline and
 * without waiting for the server. The backend call is fire-and-forget: errors
 * are logged and never propagated to the caller, keeping the practice flow
 * non-blocking.
 *
 * `clientResultId` is set to the local result ID to make the backend write
 * idempotent (safe retries / duplicate submissions).
 */
@Injectable({ providedIn: 'root' })
export class LearningResultRecorderService {
  private readonly resultsStore = inject(LearningResultsStore);
  private readonly api = inject(LearningApiService);
  private readonly logger = inject(AppLoggerService);

  /**
   * Persists a learning result locally and syncs it to the backend.
   *
   * @param result - The learning result produced by the practice session.
   */
  record(result: LearningResult): void {
    this.resultsStore.addResult(result);

    const payload: LearningResult = {
      ...result,
      clientResultId: result.clientResultId ?? result.id,
    };

    void this.api.record(payload).catch((error: unknown) => {
      this.logger.warn('Learning: failed to sync result to backend', error);
    });
  }
}
