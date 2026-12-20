import type { CardDirection, LanguagePair } from '../../language-pair/model/language-pair.types';

/**
 * A single answer result recorded during a learning session.
 *
 * @remarks
 * Stored in LearningResultsStore and used for progress tracking and analytics.
 */
export type LearningResult = {
  id: string;
  userId: string;
  cardId: string;
  scenarioId?: string;
  correct: boolean;
  answeredAt: string;
  languagePair?: LanguagePair;
  direction?: CardDirection;
  programId?: string; // G17 — optional for progress aggregation by program
  lessonId?: string;
  courseId?: string;
  /** Client-generated idempotency key (`POST /learning/results`). */
  clientResultId?: string;
  /** Numeric language pair ID as reported by the backend. */
  languagePairId?: string;
  /** Server-side creation timestamp (ISO 8601). */
  createdAt?: string;
  /** Time spent answering the card, in milliseconds. */
  timeSpentMs?: number;
  /** Attempt number for the card within the session (1-based). */
  attemptNumber?: number;
  /** Whether a hint was used for this answer. */
  hintUsed?: boolean;
  /** Selected option index for option-based cards. */
  optionIndex?: number;
};
