/**
 * A lesson within a program, containing scenarios and prerequisites.
 *
 * @remarks
 * Lessons are ordered sequentially and may have prerequisite lessons that must be completed first.
 * `languagePairId` and `courseId` are inherited from the parent program/course chain.
 */
export type Lesson = {
  id: string;
  /** Stable human-readable slug for API resolution / lossless export. */
  slug?: string;
  programId: string;
  title: string;
  description: string;
  scenarioIds: readonly string[];
  prerequisiteLessonIds: readonly string[];
  order: number;
  /** ISO 8601 creation timestamp (informational; used by lossless export). */
  createdAt?: string;
  updatedAt: string;
  /** Content visibility (`PUBLIC` / `UNLISTED` / `PRIVATE`). */
  visibility?: 'PUBLIC' | 'UNLISTED' | 'PRIVATE';
  published?: boolean;
  requiredTier?: 'FREE' | 'STARTER' | 'GROWTH' | 'PREMIUM';
  /** Numeric language pair ID (from `language_pairs.id`), inherited from parent course. */
  languagePairId?: number;
  /** Course ID this lesson belongs to (inherited from parent program → course). */
  courseId?: string;
  /** ID of the lesson author. */
  authorId?: string;
  /** Author's idea text for lesson generation (Markdown). */
  authoringIdea?: string;
  /** ISO 8601 timestamp of the last idea modification (server-managed, read-only). */
  ideaUpdatedAt?: string;
};
