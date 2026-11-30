/**
 * Access tier for a program.
 *
 * Maps to backend `ProgramRequiredTier`: `FREE`, `STARTER`, `GROWTH`, `PREMIUM`.
 */
export type ProgramRequiredTier = 'FREE' | 'STARTER' | 'GROWTH' | 'PREMIUM';

/**
 * A program: a learning track within a Course, containing ordered lessons.
 *
 * @remarks
 * Programs are the intermediate level between Course and Lesson:
 * Course → Program → Lesson → Scenario → Card.
 *
 * Programs are authored by a user and belong to a single Course.
 * They do not have their own `LanguagePair` — the scope is inherited from the parent Course.
 */
export type Program = {
  /** Unique program identifier. */
  id: string;
  /** Stable human-readable slug for API resolution / lossless export. */
  slug?: string;
  /** ID of the parent Course this program belongs to. */
  courseId: string;
  /** Display title of the program. */
  title: string;
  /** Program description shown in the catalog. */
  description: string;
  /** IDs of lessons contained in this program, in order. */
  lessonIds?: readonly string[];
  /** Display order within the parent Course. */
  order: number;
  /** Required access tier. */
  requiredTier?: ProgramRequiredTier;
  /** Language pair ID — inherited from the parent course. */
  languagePairId?: number;
  /** Whether the program is published. */
  published?: boolean;
  /** ISO 8601 creation timestamp (informational; used by lossless export). */
  createdAt?: string;
  /** ISO 8601 timestamp of the last update. */
  updatedAt: string;
  /** Content visibility (`PUBLIC` / `UNLISTED` / `PRIVATE`). */
  visibility?: 'PUBLIC' | 'UNLISTED' | 'PRIVATE';
  /** IDs of prerequisite programs that must be completed first. */
  prerequisiteProgramIds?: readonly string[];
  /** ID of the program author. */
  authorId?: string;
  /** Author's idea text for program generation (Markdown). */
  authoringIdea?: string;
  /** ISO 8601 timestamp of the last idea modification. */
  ideaUpdatedAt?: string;
};

/**
 * A program with its lessons fully resolved.
 *
 * @remarks
 * Used in the course builder and journey map where lesson details are needed.
 */
export type ProgramWithLessons = Program & {
  /** Resolved lesson objects with full metadata. */
  lessons: readonly import('../../course/model').Lesson[];
};
