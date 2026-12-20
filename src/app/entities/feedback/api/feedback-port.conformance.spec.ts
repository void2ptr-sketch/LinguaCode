import type { FeedbackPort } from './feedback.port';
import { FeedbackApiService } from './feedback.service';

/**
 * Compile-time contract conformance.
 *
 * The API service must satisfy the `FeedbackPort` contract. A mismatch
 * produces a compile-time error.
 */
type ApiServiceConforms = FeedbackApiService extends FeedbackPort ? true : false;

const apiServiceConforms: ApiServiceConforms = true;

describe('FeedbackPort conformance', () => {
  it('FeedbackApiService implements the port contract', () => {
    expect(apiServiceConforms).toBe(true);
  });
});
