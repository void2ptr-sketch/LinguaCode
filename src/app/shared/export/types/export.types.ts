/**
 * Типы для подсистемы экспорта.
 *
 * @remarks
 * Domain-agnostic типы: формат, опции, результат, прогресс,Kind сущности.
 * Определяем локально для избежания циклической зависимости `shared/` → `features/`.
 */

/** Kind сущности в иерархии: Card → Scenario → Lesson → Program → Course. */
export type ExportEntityKind = 'card' | 'scenario' | 'lesson' | 'program' | 'course';

/**
 * Формат экспорта.
 *
 * @remarks
 * `zip` используется только для backend-SCORM-выгрузки
 * (`ExportService.exportScorm`); pipeline-адаптеров для него нет.
 */
export type ExportFormat = 'pdf' | 'json' | 'zip';

/** Ссылка на предка корневого узла в иерархии. */
export type ExportScopeAncestor = {
  /** ID предка. */
  id: string;
  /** Отображаемое название предка. */
  title: string;
};

/**
 * Область экспорта: корневой узел и его предки.
 *
 * @remarks
 * Domain-agnostic контракт: позволяет формату (PDF) строить документ,
 * ограниченный выбранным узлом, не зная о доменных моделях и feature-слоях.
 * `ancestors` опциональны и заполняются вызывающей стороной (страница
 * Проводника контента) из уже загруженного дерева.
 */
export type ExportScope = {
  /** Kind корневого узла. */
  kind: ExportEntityKind;
  /** ID корневого узла. */
  id: string;
  /** Отображаемое название корневого узла (заголовок документа/файла). */
  title: string;
  /** Доступные предки корневого узла (Course → Program → Lesson → Scenario). */
  ancestors?: {
    course?: ExportScopeAncestor;
    program?: ExportScopeAncestor;
    lesson?: ExportScopeAncestor;
    scenario?: ExportScopeAncestor;
  };
};

/** Версия CourseBundle для JSON-экспорта. */
export type ExportBundleVersion = 'v1' | 'v2' | 'v3' | 'v4' | 'v5';

/** Опции экспорта. */
export type ExportOptions = {
  /** Включить подсказки/ответы в PDF. */
  includeHints?: boolean;
  /** Версия CourseBundle (для JSON). */
  bundleVersion?: ExportBundleVersion;
  /** Область экспорта (корневой узел + предки). */
  scope?: ExportScope;
  /** ID автора экспорта (переопределяет `course.authorId` в v3). */
  sourceAuthorId?: string;
  /** Дополнительные опции формата. */
  [key: string]: unknown;
};

/**
 * Нефатальное предупреждение экспорта.
 *
 * @remarks
 * Источник — `warnings` бандла курса (например,
 * `COURSE_LANGUAGE_PAIR_MISSING`) либо локальные предупреждения pipeline.
 *
 * Локальные коды v4-трансформера:
 * - `CRITERIA_STRUCTURAL_FILTERS_DROPPED`;
 * - `AUTHOR_LOGIN_FALLBACK`;
 * - `NODE_AUTHOR_INHERITED`.
 */
export type ExportWarning = {
  /** Машиночитаемый код. */
  code?: string;
  /** ID курса, к которому относится предупреждение. */
  courseId?: number;
  /** Человекочитаемое сообщение (если backend его прислал). */
  message?: string;
};

/** Результат экспорта. */
export type ExportResult = {
  /** Формат результата. */
  format: ExportFormat;
  /** Blob с данными. */
  blob: Blob;
  /** Имя файла для сохранения. */
  fileName: string;
  /** Нефатальные предупреждения, которые нужно показать пользователю. */
  warnings?: readonly ExportWarning[];
};

/** Прогресс крупного экспорта. */
export type ExportProgress = {
  /** Процент выполнения 0–100. */
  percent: number;
  /** Текущий статус. */
  status: string;
  /** Kind обрабатываемой сущности (если применимо). */
  entityKind?: ExportEntityKind;
};

/** Экспорт-экшен для параметризованного диалога экспорта. */
export type ExportAction =
  | { type: 'pdf'; withHints: boolean }
  | { type: 'json'; version: ExportBundleVersion }
  | { type: 'scorm' }
  | { type: 'import' };
