/**
 * Типы для подсистемы экспорта.
 *
 * @remarks
 * Domain-agnostic типы: формат, опции, результат, прогресс,Kind сущности.
 * Определяем локально для избежания циклической зависимости `shared/` → `features/`.
 */

/** Kind сущности в иерархии: Card → Scenario → Lesson → Program → Course. */
export type ExportEntityKind = 'card' | 'scenario' | 'lesson' | 'program' | 'course';

/** Формат экспорта. */
export type ExportFormat = 'pdf' | 'json';

/** Опции экспорта. */
export type ExportOptions = {
  /** Включить подсказки/ответы в PDF. */
  includeHints?: boolean;
  /** Версия CourseBundle (для JSON). */
  bundleVersion?: 'v1' | 'v2';
  /** Дополнительные опции формата. */
  [key: string]: unknown;
};

/** Результат экспорта. */
export type ExportResult = {
  /** Формат результата. */
  format: ExportFormat;
  /** Blob с данными. */
  blob: Blob;
  /** Имя файла для сохранения. */
  fileName: string;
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
  | { type: 'json'; version: 'v1' | 'v2' }
  | { type: 'scorm' }
  | { type: 'import' };
