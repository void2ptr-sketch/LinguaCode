/**
 * Levels of the content hierarchy that can be completed by a practice session.
 *
 * @remarks
 * Ordered from the narrowest (`scenario`) to the widest (`course`) scope.
 */
export type CompletionLevel = 'scenario' | 'lesson' | 'program' | 'course';

/** Result block for a single completed level. */
export type CompletionLevelBlock = {
  level: CompletionLevel;
  title: string;
  answered: number;
  total: number;
  correct: number;
  accuracyPercent: number;
  progressPercent: number;
};

/** A single "what to pay attention to" item shown in the dialog. */
export type AttentionItem = {
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
  targetScenarioId?: string;
};

/** Suggested next step after the session completes. */
export type CompletionNextAction =
  | { kind: 'next-scenario'; scenarioId: string; label: string }
  | { kind: 'next-lesson'; lessonId: string; label: string }
  | { kind: 'next-program'; programId: string; label: string }
  | { kind: 'journey'; courseId: string; label: string }
  | { kind: 'catalog'; label: string }
  | { kind: 'restart'; label: string };

/** Aggregated completion summary rendered by the motivational dialog. */
export type CompletionSummary = {
  maxLevel: CompletionLevel;
  levelBlocks: readonly CompletionLevelBlock[];
  session: {
    answered: number;
    correct: number;
    accuracyPercent: number;
  };
  attention: readonly AttentionItem[];
  motivation: {
    headline: string;
    body: string;
  };
  nextAction: CompletionNextAction | null;
};

/** Action returned by the motivational completion dialog. */
export type CompletionDialogAction = 'next' | 'restart' | 'journey' | 'catalog' | 'close';

/** Data passed to the motivational completion dialog via `MAT_DIALOG_DATA`. */
export type MotivationalCompletionDialogData = {
  summary: CompletionSummary;
};
