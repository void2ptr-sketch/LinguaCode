/**
 * Backend DTO types — exact match for Spring Boot CardDto.
 *
 * @remarks
 * These types represent the wire format returned by the backend API.
 * The `content` and `tags` fields are JSONB strings that must be
 * parsed and transformed by `CardContentAdapter` into rich frontend types.
 *
 * @see card-backend-adapter.ts
 */

import type {
  DrawCharacterTarget,
  DrawPracticeMode,
  DrawStrokeGuide,
} from '../../phonetic/model/draw-practice.types';
import type { PhoneticLexeme, ToneMark } from '../../phonetic/model/phonetic-content.types';

/**
 * Card difficulty levels — matches backend `CardDifficulty` enum.
 */
export type BackendCardDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';

/**
 * Card kind — matches backend `CardKind` enum (uppercase).
 */
export type BackendCardKind =
  | 'SELECT'
  | 'CODE_SELECT'
  | 'MEMORY'
  | 'SYMBOL'
  | 'SOUND'
  | 'TIMED'
  | 'KEYBOARD'
  | 'DRAW'
  | 'TONE'
  | 'READING'
  | 'FLIP'
  | 'CLOZE'
  | 'CODE_TRACE';

/**
 * Payment tier — matches backend `PaymentTier` enum.
 */
export type BackendPaymentTier = 'FREE' | 'STARTER' | 'GROWTH' | 'PREMIUM';

/**
 * Backend card DTO — the exact shape returned by `GET /api/v1/cards/{id}`.
 *
 * @remarks
 * `dataJson` is a JSONB string containing kind-specific data.
 * `tags` is a JSONB string containing an array of tag strings.
 */
export type BackendCardDto = {
  /** Unique card identifier (Long/SERIAL). */
  id: number;
  /** Card title. */
  title: string;
  /** Card kind (uppercase, e.g. 'SELECT'). */
  kind: BackendCardKind;
  /** Content-based slug identifier (e.g. 'draw-radical-001'). */
  slug: string;
  /** ID of the card author (Long). */
  authorId: number;
  /** JSONB string with card-specific content (real API) or structured object (mock). */
  dataJson: string | Record<string, unknown>;
  /** JSONB string with tags array. */
  tags: string;
  /** Difficulty level (uppercase). */
  difficulty: BackendCardDifficulty | null;
  /** Minimum payment tier required to access this card. */
  requiredTier: BackendPaymentTier;
  /** Numeric ID of the language pair (`language_pairs.id`). */
  languagePairId?: number;
  /** ID of the Course this card belongs to (may be null). */
  courseId?: number;
  /** ID of the Program this card belongs to (may be null). */
  programId?: number;
  /** ID of the Lesson this card belongs to (may be null). */
  lessonId?: number;
  /** ID of the Scenario this card belongs to (may be null). */
  scenarioId?: number;
  /** Position of the card inside its scenario (API field `order`). */
  order?: number;
  /** DB column alias for `order` (`cards.card_order` / link table). */
  card_order?: number;
  /** Whether the card is published and visible to learners. */
  published?: boolean;
  /** Creation timestamp (ISO 8601). */
  createdAt: string;
  /** Last update timestamp (ISO 8601). */
  updatedAt: string;
  /** Author's idea text for card generation (Markdown). */
  authoringIdea?: string;
  /** ISO 8601 timestamp of the last idea modification (server-managed). */
  ideaUpdatedAt?: string;
};

/**
 * Paginated backend response for list/search endpoints.
 *
 * @remarks
 * Matches `ApiListResponse<BackendCardDto>` from the backend.
 */
export type BackendCardPage = {
  /** Array of card DTOs. */
  data: readonly BackendCardDto[];
  /** Total number of items. */
  total: number;
};

/**
 * Parsed content payload for each card kind.
 *
 * @remarks
 * After parsing `BackendCardDto.content`, this union represents
 * the structured data for each kind. Used internally by the adapter.
 */
export type ParsedCardContent =
  | {
      kind: 'SELECT';
      promptKnown: string;
      optionsLearning: string[];
      correctIndex: number;
      direction?: string;
    }
  | {
      kind: 'CODE_SELECT';
      caption?: string;
      prompt: { code: string; language: string };
      options: { code: string; language: string }[];
      correctIndex: number;
    }
  | { kind: 'MEMORY'; promptKnown: string; pairs: { known: string; learning: string }[] }
  | {
      kind: 'SYMBOL';
      promptKnown: string;
      symbols: string[];
      correctIndex: number;
      direction?: string;
    }
  | {
      kind: 'SOUND';
      promptKnown: string;
      audioLabelLearning: string;
      optionsKnown: string[];
      correctIndex: number;
      direction?: string;
    }
  | {
      kind: 'TIMED';
      promptKnown: string;
      optionsLearning: string[];
      correctIndex: number;
      timeLimitSec: number;
      direction?: string;
    }
  | { kind: 'KEYBOARD'; promptKnown: string; acceptedAnswers: string[]; direction?: string }
  | {
      kind: 'DRAW';
      promptKnown: string;
      referenceHintKnown: string;
      meaningKnown?: string;
      practiceMode?: DrawPracticeMode;
      targetCharacter?: string;
      promptLexeme?: PhoneticLexeme;
      strokeGuides?: readonly DrawStrokeGuide[];
      radicalHint?: string;
      characterTargets?: readonly DrawCharacterTarget[];
    }
  | {
      kind: 'TONE';
      promptKnown: string;
      syllableBase: string;
      /** Canonical numeric tone marks (`1–5`), never strings. */
      toneOptions: ToneMark[];
      correctIndex: number;
      direction?: string;
    }
  | {
      kind: 'READING';
      promptKnown: string;
      optionsLearning: string[];
      correctIndex: number;
      direction?: string;
    }
  | { kind: 'FLIP'; front: string; back: string }
  | {
      kind: 'CLOZE';
      promptKnown: string;
      correctAnswer: string;
      options?: string[];
      correctIndex?: number;
    }
  | {
      kind: 'CODE_TRACE';
      caption?: string;
      question?: string;
      code: { code: string; language: string };
      outputOptions: string[];
      correctIndex: number;
    };

/**
 * Payload for creating a card — matches backend `CreateCardRequest`.
 *
 * @remarks
 * `dataJson` and `tags` are JSON-encoded strings (JSONB).
 * `kind` and `difficulty` use uppercase enum values.
 * `requiredTier` specifies the minimum payment tier for access.
 * The `id` is generated by the backend (SERIAL).
 */
export type BackendCardCreatePayload = {
  /** Card title. */
  title: string;
  kind: BackendCardKind;
  /** Content-based slug identifier; backend generates it when blank. */
  slug?: string;
  /** JSON-encoded kind-specific content. */
  dataJson: string;
  /** JSON-encoded tags array. */
  tags: string;
  /** Difficulty level (uppercase). */
  difficulty: BackendCardDifficulty | null;
  /** Minimum payment tier required for access. */
  requiredTier: BackendPaymentTier;
  /** Numeric ID of the language pair (`language_pairs.id`). */
  languagePairId?: number | null;
  /** ID of the Course this card belongs to. */
  courseId?: number | null;
  /** ID of the Program this card belongs to. */
  programId?: number | null;
  /** ID of the Lesson this card belongs to. */
  lessonId?: number | null;
  /** ID of the Scenario this card belongs to. */
  scenarioId?: number | null;
  /** Position of the card inside its scenario (`card_order`). */
  order?: number;
  /** Whether the card is published and visible to learners. */
  published?: boolean;
  /** Author's idea text for card generation (Markdown). */
  authoringIdea?: string;
};

/**
 * Payload for updating a card — matches backend `UpdateCardRequest`.
 *
 * @remarks
 * All fields are optional. `dataJson` and `tags` are JSON-encoded strings.
 */
export type BackendCardUpdatePayload = {
  title?: string;
  kind?: BackendCardKind;
  slug?: string;
  dataJson?: string;
  tags?: string;
  difficulty?: BackendCardDifficulty | null;
  requiredTier?: BackendPaymentTier;
  /** Numeric ID of the language pair (`language_pairs.id`). */
  languagePairId?: number | null;
  /** ID of the Course this card belongs to. */
  courseId?: number | null;
  /** ID of the Program this card belongs to. */
  programId?: number | null;
  /** ID of the Lesson this card belongs to. */
  lessonId?: number | null;
  /** ID of the Scenario this card belongs to. */
  scenarioId?: number | null;
  /** Position of the card inside its scenario (`card_order`). */
  order?: number;
  /** Whether the card is published and visible to learners. */
  published?: boolean;
  /** Author's idea text for card generation (Markdown). */
  authoringIdea?: string;
};
