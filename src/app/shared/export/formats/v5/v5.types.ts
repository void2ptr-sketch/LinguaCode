/**
 * Типы для Educational Sharing API v5.
 *
 * @remarks
 * V5 — nested-документ с `ref` вместо numeric ID.
 * Формат определяется автоматически: документ с `formatVersion: 5` = v5.
 *
 * Структура: course → programs → lessons → scenarios → cards.
 */

import type { ExportEntityKind } from '../../types/export.types';
import type { ContentLanguage } from '../../../../entities/card/model';

// ──────────────────────────────────────────────
// V5 Root & Scope
// ──────────────────────────────────────────────

/** Корневая запись v5-пакета. */
export type V5Root = {
  /** Kind корневого узла. */
  kind: ExportEntityKind;
  /** File-local ref корневого узла. */
  ref: string;
  /** Отображаемое название. */
  title: string;
  /** Помечен ли корень detached (card в criteria-сценарии). */
  detached?: boolean;
};

/** Путь в иерархии (scope path entry). */
export type V5ScopePathEntry = {
  /** Kind узла. */
  kind: ExportEntityKind;
  /** Ref узла. */
  ref: string;
  /** Название узла. */
  title: string;
};

/** Область экспорта v5. */
export type V5Scope = {
  /** Kind корневого узла. */
  kind: ExportEntityKind;
  /** Ref корневого узла. */
  ref: string;
  /** Название корневого узла. */
  title: string;
  /** Полный путь от курса до корня. */
  path: V5ScopePathEntry[];
  /** Предки (path без последнего элемента). */
  ancestors: V5ScopePathEntry[];
  /** Режим прикрепления карточки (только для card-root). */
  cardAttachment?: 'detached' | 'cardSource';
};

// ──────────────────────────────────────────────
// V5 Language Pair
// ──────────────────────────────────────────────

/** Языковая пара v5. */
export type V5LanguagePair = {
  /** Известный язык (код). */
  known: ContentLanguage;
  /** Изучаемый язык (код). */
  learning: ContentLanguage;
};

// ──────────────────────────────────────────────
// V5 Author
// ──────────────────────────────────────────────

/** Автор узла. */
export type V5Author = {
  /** Логин автора. */
  login: string;
};

// ──────────────────────────────────────────────
// V5 Authoring
// ──────────────────────────────────────────────

/** Authoring курса v5. */
export type V5Authoring = {
  idea?: string;
  ideaUpdatedAt?: string;
  status?: string;
  materializedAt?: string;
  lastError?: string | null;
};

// ──────────────────────────────────────────────
// V5 Practice Settings
// ──────────────────────────────────────────────

/** Practice settings курса v5. */
export type V5PracticeSettings = Record<string, unknown>;

// ──────────────────────────────────────────────
// V5 Course Node
// ──────────────────────────────────────────────

/** Узел курса v5. */
export type V5CourseNode = {
  /** File-local ref. */
  ref: string;
  /** Название. */
  title: string;
  /** Описание. */
  description?: string;
  /** Языковая пара. */
  languagePair: V5LanguagePair;
  /** Опубликован. */
  published?: boolean;
  /** Slug. */
  slug?: string;
  /** Natural key. */
  naturalKey?: string;
  /** Требуемый уровень. */
  requiredTier?: string;
  /** Видимость. */
  visibility?: string;
  /** Порядок. */
  order?: number;
  /** Дата создания. */
  createdAt?: string;
  /** Дата обновления. */
  updatedAt?: string;
  /** Автор. */
  author?: V5Author;
  /** Authoring метаданные. */
  authoring?: V5Authoring;
  /** Идеи автора. */
  authoringIdea?: string;
  /** Дата идеи. */
  ideaUpdatedAt?: string;
  /** Настройки практики. */
  practiceSettings?: V5PracticeSettings;
  /** Вложенные программы. */
  programs: V5ProgramNode[];
};

// ──────────────────────────────────────────────
// V5 Program Node
// ──────────────────────────────────────────────

/** Узел программы v5. */
export type V5ProgramNode = {
  ref: string;
  title: string;
  description?: string;
  lessons: V5LessonNode[];
  prerequisiteRefs?: string[];
  published?: boolean;
  slug?: string;
  naturalKey?: string;
  requiredTier?: string;
  visibility?: string;
  order?: number;
  authoringIdea?: string;
  ideaUpdatedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  placeholder?: boolean;
};

// ──────────────────────────────────────────────
// V5 Lesson Node
// ──────────────────────────────────────────────

/** Узел урока v5. */
export type V5LessonNode = {
  ref: string;
  title: string;
  description?: string;
  scenarios: V5ScenarioNode[];
  prerequisiteRefs?: string[];
  published?: boolean;
  slug?: string;
  naturalKey?: string;
  requiredTier?: string;
  visibility?: string;
  order?: number;
  authoringIdea?: string;
  ideaUpdatedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  placeholder?: boolean;
};

// ──────────────────────────────────────────────
// V5 Scenario Node
// ──────────────────────────────────────────────

/** Источник карточек сценария v5. */
export type V5ScenarioCardSource =
  | { mode: 'fixed' }
  | { mode: 'snapshot'; frozenAt?: string; criteria?: Record<string, unknown>; limit?: number }
  | {
      mode: 'criteria';
      criteria: Record<string, unknown>;
      resolvable: false;
      limit?: number;
      sort?: string;
      seed?: string;
    };

/** Узел сценария v5. */
export type V5ScenarioNode = {
  ref: string;
  title: string;
  description?: string;
  published?: boolean;
  cardSource: V5ScenarioCardSource;
  cards: V5CardNode[];
  naturalKey?: string;
  slug?: string;
  requiredTier?: string;
  visibility?: string;
  order?: number;
  createdAt?: string;
  updatedAt?: string;
  authoringIdea?: string;
  ideaUpdatedAt?: string;
};

// ──────────────────────────────────────────────
// V5 Card Node
// ──────────────────────────────────────────────

/** Мета карточки v5. */
export type V5CardMeta = {
  pinyin: string | null;
  tones: number[] | null;
  knownLanguage?: ContentLanguage;
  learningLanguage?: ContentLanguage;
  updatedAt?: string;
  [key: string]: unknown;
};

/** Узел карточки v5. */
export type V5CardNode = {
  ref: string;
  slug?: string;
  naturalKey?: string;
  authoringIdea?: string;
  ideaUpdatedAt?: string;
  kind: string;
  title: string;
  appearance?: Record<string, unknown>;
  meta: V5CardMeta;
  published?: boolean;
  requiredTier?: string;
  difficulty?: string;
  tags?: string[];
  placeholder?: boolean;
  [key: string]: unknown;
};

// ──────────────────────────────────────────────
// V5 External Reference
// ──────────────────────────────────────────────

/** Внешняя ссылка v5. */
export type V5ExternalReference = {
  kind: ExportEntityKind;
  slug?: string;
  title: string;
  relation: string;
  fromRef: string;
};

// ──────────────────────────────────────────────
// V5 Stats
// ──────────────────────────────────────────────

/** Статистика v5-пакета. */
export type V5Stats = {
  programs?: number;
  lessons?: number;
  scenarios?: number;
  cards?: number;
};

// ──────────────────────────────────────────────
// V5 Bundle (root type)
// ──────────────────────────────────────────────

/**
 * CourseBundle v5 — nested-документ.
 *
 * @remarks
 * Структура: course → programs → lessons → scenarios → cards.
 * Все связи выражены через `ref`, numeric ID отсутствуют.
 */
export type CourseBundleV5 = {
  /** Версия формата: `5`. */
  formatVersion: 5;
  /** ISO 8601 timestamp экспорта. */
  exportedAt: string;
  /** Область экспорта. */
  scope: V5Scope;
  /** Корневая запись. */
  root: V5Root;
  /** Узел курса. */
  course: V5CourseNode;
  /** Статистика. */
  stats?: V5Stats;
  /** Автор источника. */
  sourceAuthor?: V5Author;
  /** Внешние ссылки. */
  externalReferences?: V5ExternalReference[];
  /** Detached-карточки (criteria сценарии). */
  detachedCards?: V5CardNode[];
};

// ──────────────────────────────────────────────
// V5 Import/Export params
// ──────────────────────────────────────────────

/** Scope v5 для определения root kind. */
export type V5ScopeKind = ExportEntityKind;

/** Ответ импорта v5 (ContentSharingImportResponse). */
export type V5ImportResponse = {
  /** ID созданного корневого узла. */
  rootId?: number;
  /** Тип корневого узла. */
  rootType?: string;
  /** Предупреждения. */
  warnings?: V5ImportWarning[];
};

/** Предупреждение импорта v5. */
export type V5ImportWarning = {
  code: string;
  message?: string;
  path?: string;
  nodeId?: number;
};

/** Тело запроса импорта v5 (JsonNode). */
export type V5ImportRequest = Record<string, unknown>;
