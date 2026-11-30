import type {
  Card,
  CardAppearance,
  CardDifficulty,
  CardIndexMetaOverride,
  CardKind,
  CardPaymentTier,
  ContentLanguage,
} from '../../card/model';
import type { Course, CourseAuthoring, CoursePracticeSettings, Lesson } from '../model';
import type { Program, ProgramRequiredTier } from '../../program/model';
import type { Scenario, ScenarioCardSort } from '../../scenario/model';
import type { ToneMark } from '../../phonetic/model/phonetic-content.types';

// ──────────────────────────────────────────────
// CourseBundle v2 — вложенная древовидная структура
// ──────────────────────────────────────────────

/**
 * Корневой тип пакета курса (формат v2).
 *
 * @remarks
 * Вложенная древовидная структура: Course → Programs → Lessons → Scenarios → Cards.
 * Каждый уровень сохраняет ВСЕ свои поля + поле `order` для явного порядка.
 *
 * @example
 * ```json
 * {
 *   "formatVersion": 2,
 *   "exportedAt": "2026-11-18T00:00:00.000Z",
 *   "sourceAuthorId": "user-123",
 *   "course": {
 *     "id": "course-1",
 *     "title": "Иероглифы",
 *     "description": "Изучение иероглифов",
 *     "authorId": "user-123",
 *     "slug": "course-hanzi",
 *     "languagePair": { "source": "ru", "target": "zh" },
 *     "programIds": ["prog-1"],
 *     "order": 0,
 *     "published": true,
 *     "updatedAt": "2026-11-18T00:00:00.000Z",
 *     "authoring": {
 *       "idea": "Курс базовых иероглифов для начинающих с нуля",
 *       "status": "materialized",
 *       "ideaUpdatedAt": "2026-11-18T00:00:00.000Z",
 *       "materializedAt": "2026-11-18T00:00:00.000Z",
 *       "lastError": null
 *     },
 *     "practiceSettings": { "mode": "guided" }
 *   },
 *   "programs": [
 *     {
 *       "program": { "id": "prog-1", "courseId": "course-1", ... },
 *       "order": 0,
 *       "lessons": [
 *         {
 *           "lesson": { "id": "lesson-1", "programId": "prog-1", ... },
 *           "order": 0,
 *           "scenarios": [
 *             {
 *               "scenario": { "id": "scen-1", "title": "Базовые слова", ... },
 *               "order": 0,
 *               "cards": [
 *                 {
 *                   "card": { "id": "card-1", "kind": "select", ... },
 *                   "order": 0,
 *                   "meta": { "pinyin": "zhuō zi", "tones": [1, 5], "difficulty": "beginner", "tags": [...] }
 *                 }
 *               ]
 *             }
 *           ]
 *         }
 *       ]
 *     }
 *   ]
 * }
 * ```
 */
export type CourseBundle = {
  /** Версия формата: `2` для новой структуры. */
  formatVersion: 2;
  /** ISO 8601 timestamp экспорта. */
  exportedAt: string;
  /** ID автора из localStorage (обычно 'local-user'). */
  sourceAuthorId?: string;
  /** Единственный курс (не массив). */
  course: Course;
  /** Программы на верхнем уровне с порядком. */
  programs: ProgramBundle[];
};

/**
 * Программа с вложенными уроками и порядком.
 *
 * @remarks
 * `courseId` is omitted in the bundle — context is known from the parent Course.
 */
export type ProgramBundle = {
  /** Program with cross-entity references removed (courseId is omitted). */
  program: Omit<Program, 'courseId'>;
  /** Порядок программы в курсе. */
  order: number;
  /** Исходный порядок программы до переиндексации (lossless re-import). */
  sourceOrder?: number;
  /** Вложенные уроки. */
  lessons: LessonBundle[];
};

/**
 * Урок с вложенными сценариями и порядком.
 *
 * @remarks
 * `programId` and `courseId` are omitted — context is known from parent Program/Course.
 */
export type LessonBundle = {
  /** Lesson with cross-entity references removed (programId, courseId are omitted). */
  lesson: Omit<Lesson, 'programId' | 'courseId'>;
  /** Порядок урока в программе. */
  order: number;
  /** Исходный порядок урока до переиндексации (lossless re-import). */
  sourceOrder?: number;
  /** Вложенные сценарии. */
  scenarios: ScenarioBundle[];
};

/**
 * Сценарий с вложенными карточками и порядком.
 *
 * @remarks
 * `lessonId`, `courseId`, and `programId` are omitted — context is known from parent Lesson/Program/Course.
 */
export type ScenarioBundle = {
  /** Scenario with cross-entity references removed (lessonId, courseId, programId are omitted). */
  scenario: Omit<Scenario, 'lessonId' | 'courseId' | 'programId'>;
  /** Порядок сценария в уроке. */
  order: number;
  /** Исходный порядок сценария до переиндексации (lossless re-import). */
  sourceOrder?: number;
  /** Вложенные карточки. */
  cards: CardBundle[];
};

/**
 * Карточка с порядком и объединёнными метаданными.
 *
 * @remarks
 * `courseId`, `lessonId`, `scenarioId`, and `programId` are omitted — context is known from parent Scenario/Lesson/Program/Course.
 */
export type CardBundle = {
  /** Card with cross-entity references removed (courseId, lessonId, scenarioId, programId are omitted). */
  card: Omit<Card, 'courseId' | 'lessonId' | 'scenarioId' | 'programId'>;
  /** Порядок карточки в сценарии. */
  order: number;
  /** Исходный порядок карточки до переиндексации (lossless re-import). */
  sourceOrder?: number;
  /** Объединённые метаданные (card.meta + cardIndexMeta). */
  meta: CardIndexMetaOverride;
};

// ──────────────────────────────────────────────
// CourseBundle v1 — обратная совместимость
// ──────────────────────────────────────────────

/**
 * Корневой тип пакета курса (формат v1, плоские массивы).
 *
 * @remarks
 * Старый формат для обратной совместимости. При импорте конвертируется во внутреннее представление v2.
 */
export type CourseBundleV1 = {
  /** Всегда `1` для формата v1. */
  formatVersion: 1;
  /** ISO 8601 timestamp экспорта. */
  exportedAt: string;
  /** ID автора из localStorage. */
  sourceAuthorId?: string;
  /** Плоские массивы: курсы, программы, уроки. */
  course: {
    courses: Course[];
    programs: Program[];
    lessons: Lesson[];
  };
  /** Все сценарии, referenced by the course's lessons. */
  scenarios: Scenario[];
  /** Все карточки, referenced by the scenarios. */
  cards: Card[];
  /** Мета-данные карточек из cardIndexMeta. */
  cardIndexMeta: Record<string, CardIndexMetaOverride>;
};

// ──────────────────────────────────────────────
// CourseBundle v3 — node-scoped export
// ──────────────────────────────────────────────

/** Kind сущности в node-scoped CourseBundle v3. */
export type CourseBundleEntityKind = 'course' | 'program' | 'lesson' | 'scenario' | 'card';

/** Один узел в цепочке `course → ... → root`. */
export type CourseBundleScopePathEntry = {
  /** Kind узла. */
  kind: CourseBundleEntityKind;
  /** ID узла. */
  id: string;
  /** Отображаемое название узла. */
  title: string;
};

/**
 * Область экспорта v3: выбранный узел, путь до него и предки.
 */
export type CourseBundleScope = {
  /** Kind корневого узла. */
  kind: CourseBundleEntityKind;
  /** ID корневого узла. */
  id: string;
  /** Отображаемое название корневого узла. */
  title: string;
  /** course → ... → root (включительно). */
  path: CourseBundleScopePathEntry[];
  /** course → ... → parent (без root). */
  ancestors: CourseBundleScopePathEntry[];
  /** Только для card-root: как карточка прикреплена к родительскому сценарию. */
  cardAttachment?: 'cardSource' | 'detached';
};

/**
 * Координаты выбранного узла в иерархии.
 */
export type CourseBundleRoot = {
  /** Kind корневого узла. */
  kind: CourseBundleEntityKind;
  /** ID корневого узла. */
  id: string;
  /** Отображаемое название корневого узла. */
  title: string;
  /** ID курса (обязателен). */
  courseId: string;
  /** ID программы (по наличию). */
  programId?: string;
  /** ID урока (по наличию). */
  lessonId?: string;
  /** ID сценария (по наличию). */
  scenarioId?: string;
  /** true, если card-root экспортирована отдельно от criteria-сценария. */
  detached?: boolean;
};

/**
 * Ссылка на сущность, которая находится вне экспортируемого поддерева.
 */
export type CourseBundleExternalReference = {
  /** Kind внешней сущности. */
  kind: 'program' | 'lesson' | 'card';
  /** ID внешней сущности. */
  id: string;
  /** Тип связи. */
  relation: 'prerequisiteProgram' | 'prerequisiteLesson' | 'cardUsedByScenario';
  /** ID сущности из файла, которая ссылается на внешнюю. */
  fromId: string;
};

/** Количество включённых в v3-пакет сущностей. */
export type CourseBundleStats = {
  /** Программы. */
  programs: number;
  /** Уроки. */
  lessons: number;
  /** Сценарии. */
  scenarios: number;
  /** Карточки. */
  cards: number;
};

/**
 * Node-scoped CourseBundle v3.
 *
 * @remarks
 * Самодостаточный пакет для выбранного узла: root + все потомки + полная
 * цепочка предков. Все ID-массивы авторитетны и пересобраны из включённого
 * набора; ссылки за пределы поддерева вынесены в `externalReferences`.
 */
export type CourseBundleV3 = {
  /** Всегда `3`. */
  formatVersion: 3;
  /** ISO 8601 timestamp экспорта. */
  exportedAt: string;
  /** ID автора экспорта. */
  sourceAuthorId?: string;
  /** Область экспорта (root + путь предков). */
  scope: CourseBundleScope;
  /** Координаты выбранного узла. */
  root: CourseBundleRoot;
  /** Полный course-контекст (root или предок), `programIds` отфильтрован. */
  course: Course;
  /** Только экспортируемое поддерево; предки-обёртки включены. */
  programs: ProgramBundle[];
  /** Производная проекция `cards[].meta`: cardId → meta. */
  cardIndexMeta: Record<string, CardIndexMetaOverride>;
  /** Ссылки на сущности вне поддерева. */
  externalReferences: CourseBundleExternalReference[];
  /** Только для card-root под criteria-сценарием. */
  detachedCards?: CardBundle[];
  /** Количество включённых сущностей. */
  stats: CourseBundleStats;
};

// ──────────────────────────────────────────────
// CourseBundle v4 — ID-less (вложенное дерево)
// ──────────────────────────────────────────────

/**
 * Алиас для существующего v2-типа.
 *
 * @remarks
 * Переименование `CourseBundle` → `CourseBundleV2` — отдельная задача.
 */
export type CourseBundleV2 = CourseBundle;

/** Автор экспорта: логин, а не DB ID. */
export type SourceAuthorV4 = {
  /** Opaque login: `course.author.login` либо `course.authorId`. */
  login: string;
};

/** Видимость контента (совпадает с backend `visibility`). */
export type ContentVisibilityV4 = 'PUBLIC' | 'UNLISTED' | 'PRIVATE';

/** Языковая пара кодами ContentLanguage. */
export type LanguagePairV4 = {
  known: ContentLanguage;
  learning: ContentLanguage;
};

/**
 * Метаданные карточки без ID-полей.
 *
 * @remarks
 * Канонический источник истины для `published`/`requiredTier`/`difficulty`/
 * `tags` — top-level поля [`CardNodeV4`]. В `meta` остаются каталожно-
 * фонетические поля. Legacy-поля помечены `@deprecated`, но сохранены
 * для чтения старых файлов (fallback при импорте).
 */
export type CardIndexMetaV4 = {
  knownLanguage?: ContentLanguage;
  learningLanguage?: ContentLanguage;
  /** @deprecated Используйте top-level `CardNodeV4.difficulty`. */
  difficulty?: CardDifficulty;
  /** @deprecated Используйте top-level `CardNodeV4.tags`. */
  tags?: readonly string[];
  /** @deprecated Используйте top-level `CardNodeV4.published`. */
  published?: boolean;
  /** @deprecated Используйте top-level `CardNodeV4.requiredTier`. */
  requiredTier?: CardPaymentTier;
  /** ISO 8601; информационное. */
  updatedAt?: string;
  /** Для zh обязателен ключ; значение может быть `null`. */
  pinyin?: string | null;
  /** Для zh обязателен ключ; значение может быть `null`. */
  tones?: readonly ToneMark[] | null;
};

/** Санитизированный дескриптор критериев: без структурных ID-фильтров. */
export type CardCriteriaV4 = {
  query?: string;
  knownLanguage?: ContentLanguage;
  learningLanguage?: ContentLanguage;
  difficulty?: CardDifficulty;
  kinds?: readonly CardKind[];
  tags?: readonly string[];
  published?: boolean;
};

/** Источник карточек: список выводится из вложенного `cards[]`. */
export type ScenarioCardSourceV4 =
  | { mode: 'fixed' }
  | {
      mode: 'snapshot';
      /** Момент заморозки; обязателен для snapshot. */
      frozenAt: string;
      /** Провенанс: по каким критериям был собран snapshot. */
      criteria?: CardCriteriaV4;
      limit?: number;
    }
  | {
      mode: 'criteria';
      criteria: CardCriteriaV4;
      limit?: number;
      sort?: ScenarioCardSort;
      seed?: string;
      /** В v4 всегда `false`: результат зависит от состояния целевой БД. */
      resolvable: false;
    };

/** Карточка в ID-less дереве v4. */
export type CardNodeV4 = {
  /** Явный file-local ref; если нет — вычисляется из пути. */
  ref?: string;
  /** Natural key для идемпотентного импорта. */
  slug?: string;
  /** Альтернатива slug для сущностей без slug в доменной модели. */
  naturalKey?: string;
  kind: CardKind;
  title: string;
  appearance: CardAppearance;
  /** Канонический источник каталоговых метаданных (card.meta + wrapper meta). */
  meta?: CardIndexMetaV4;
  requiredTier?: CardPaymentTier;
  published?: boolean;
  /** Видимость карточки. */
  visibility?: ContentVisibilityV4;
  difficulty?: CardDifficulty;
  tags?: readonly string[];
  createdAt?: string;
  updatedAt?: string;
  /** Авторская идея карточки (Markdown). */
  authoringIdea?: string;
  /** ISO 8601; серверное время последнего изменения идеи. */
  ideaUpdatedAt?: string;
  /** Информационный; импорт использует позицию в `cards[]`. */
  order?: number;
  /** Заглушка внешней карточки (политика `placeholder`). */
  placeholder?: true;
  /** Kind-specific поля карточки: promptKnown, optionsLearning, correctIndex и т.п. */
  [kindField: string]: unknown;
};

/** Сценарий в ID-less дереве v4. */
export type ScenarioNodeV4 = {
  ref?: string;
  slug?: string;
  naturalKey?: string;
  title: string;
  description: string;
  published: boolean;
  requiredTier?: ProgramRequiredTier;
  /** Видимость сценария. */
  visibility?: ContentVisibilityV4;
  cardSource: ScenarioCardSourceV4;
  createdAt?: string;
  updatedAt?: string;
  /** Авторская идея сценария (Markdown). */
  authoringIdea?: string;
  /** ISO 8601; серверное время последнего изменения идеи. */
  ideaUpdatedAt?: string;
  order?: number;
  cards: CardNodeV4[];
};

/** Урок в ID-less дереве v4. */
export type LessonNodeV4 = {
  ref?: string;
  slug?: string;
  naturalKey?: string;
  title: string;
  description: string;
  published?: boolean;
  requiredTier?: ProgramRequiredTier;
  /** Видимость урока. */
  visibility?: ContentVisibilityV4;
  /** Ссылки на уроки-пререквизиты внутри файла. */
  prerequisiteRefs?: string[];
  createdAt?: string;
  updatedAt?: string;
  /** Авторская идея урока (Markdown). */
  authoringIdea?: string;
  /** ISO 8601; серверное время последнего изменения идеи. */
  ideaUpdatedAt?: string;
  order?: number;
  /** Заглушка внешнего урока (политика `placeholder`). */
  placeholder?: true;
  scenarios: ScenarioNodeV4[];
};

/** Программа в ID-less дереве v4. */
export type ProgramNodeV4 = {
  ref?: string;
  slug?: string;
  naturalKey?: string;
  title: string;
  description: string;
  published?: boolean;
  requiredTier?: ProgramRequiredTier;
  /** Видимость программы. */
  visibility?: ContentVisibilityV4;
  /** Ссылки на программы-пререквизиты внутри файла. */
  prerequisiteRefs?: string[];
  authoringIdea?: string;
  ideaUpdatedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  order?: number;
  /** Заглушка внешней программы (политика `placeholder`). */
  placeholder?: true;
  lessons: LessonNodeV4[];
};

/** Курс в ID-less дереве v4. */
export type CourseNodeV4 = {
  ref?: string;
  slug?: string;
  naturalKey?: string;
  title: string;
  description: string;
  languagePair: LanguagePairV4;
  published: boolean;
  /** Минимальный тариф доступа к курсу. */
  requiredTier?: ProgramRequiredTier;
  /** Видимость курса. */
  visibility?: ContentVisibilityV4;
  /** Позиция курса в корневом каталоге; информационная. */
  order?: number;
  createdAt?: string;
  updatedAt?: string;
  /** Стабильный автор курса (логин, без DB ID). */
  author?: SourceAuthorV4;
  authoring?: CourseAuthoring;
  /** Markdown-идея курса (плоское поле import-DTO). */
  authoringIdea?: string;
  /** ISO 8601; серверное время последней правки идеи. */
  ideaUpdatedAt?: string;
  practiceSettings?: CoursePracticeSettings;
  programs: ProgramNodeV4[];
};

/** Один узел в цепочке `course → ... → root` (v4). */
export type CourseBundleScopePathEntryV4 = {
  kind: CourseBundleEntityKind;
  ref: string;
  title: string;
};

/** Область экспорта v4: выбранный узел, путь до него и предки. */
export type CourseBundleScopeV4 = {
  kind: CourseBundleEntityKind;
  ref: string;
  title: string;
  /** course → ... → root (включительно). */
  path: CourseBundleScopePathEntryV4[];
  /** course → ... → parent (без root). */
  ancestors: CourseBundleScopePathEntryV4[];
  /** Только для card-root. */
  cardAttachment?: 'cardSource' | 'detached';
};

/** Координаты выбранного узла v4. */
export type CourseBundleRootV4 = {
  kind: CourseBundleEntityKind;
  ref: string;
  title: string;
  /** true, если card-root экспортирован отдельно от criteria-сценария. */
  detached?: boolean;
};

/** Связь с сущностью вне файла (без ID). */
export type ExternalReferenceV4 = {
  kind: 'program' | 'lesson' | 'card';
  /** Natural key внешней сущности, если известен. */
  slug?: string;
  /** Человекочитаемое название для диагностики и placeholder. */
  title: string;
  relation: 'prerequisiteProgram' | 'prerequisiteLesson' | 'cardUsedByScenario';
  /** ref сущности из файла, которая ссылается на внешнюю. */
  fromRef: string;
};

/** Количество включённых в v4-пакет сущностей. */
export type CourseBundleStatsV4 = {
  programs: number;
  lessons: number;
  scenarios: number;
  /** Вложенные карточки, включая `detachedCards[]`. */
  cards: number;
};

/**
 * CourseBundle v4 (ID-less).
 *
 * @remarks
 * В файле нет ID базы. Иерархия выражена вложенностью
 * `course.programs[].lessons[].scenarios[].cards[]`, связи — file-local `ref`.
 */
export type CourseBundleV4 = {
  formatVersion: 4;
  exportedAt: string;
  sourceAuthor?: SourceAuthorV4;
  scope: CourseBundleScopeV4;
  root: CourseBundleRootV4;
  course: CourseNodeV4;
  /** Связи за пределы файла; пустой массив опускается. */
  externalReferences?: ExternalReferenceV4[];
  /** Только для card-root под criteria-сценарием. */
  detachedCards?: CardNodeV4[];
  stats?: CourseBundleStatsV4;
};

/**
 * Объединённый тип CourseBundle — поддерживает v1, v2, v3 и v4.
 */
export type CourseBundleTyped = CourseBundleV1 | CourseBundle | CourseBundleV3 | CourseBundleV4;

// ──────────────────────────────────────────────
// Валидация и ошибки
// ──────────────────────────────────────────────

/**
 * Результат валидации CourseBundle перед экспортом/импортом.
 */
export type CourseBundleValidation = {
  /** Прошла ли пакет валидацию. */
  valid: boolean;
  /** Список сообщений об ошибках, если валидация не пройдена. */
  errors: readonly string[];
};

/**
 * Ошибка, блокирующая экспорт пакета курса.
 *
 * @remarks
 * Коды ошибок: `criteria-scenario` — criteria-сценарий не поддерживается;
 * `missing-lesson` — урок не найден в пакете; `missing-scenario` — сценарий не найден;
 * `missing-card` — карточка не найдена; `missing-meta` — метаданные карточки не найдены.
 */
export type CourseBundleError = {
  /** Код ошибки, определяющий тип нарушения валидации. */
  code:
    | 'criteria-scenario'
    | 'missing-lesson'
    | 'missing-scenario'
    | 'missing-card'
    | 'missing-meta'
    | 'invalid-order'
    | 'unsupported-format';
  /** Человек-readable сообщение об ошибке. */
  message: string;
  /** ID сущности, вызвавшей ошибку. */
  entityId: string;
};
