/**
 * Типы для подсистемы импорта.
 *
 * @remarks
 * Domain-agnostic типы: формат, результат, превью, конфликт.
 */

import type { ExportEntityKind } from './export.types';

/** Формат импорта. */
export type ImportFormat = 'json';

/** Решение по конфликту. */
export type ConflictResolution = 'skip' | 'overwrite' | 'rename';

/** Конфликт при импорте. */
export type ImportConflict = {
  /** Kind сущности. */
  entityKind: ExportEntityKind;
  /** ID импортируемой сущности. */
  importEntityId: string;
  /** ID существующей сущности. */
  existingEntityId: string;
  /** Название существующей сущности. */
  existingTitle?: string;
};

/** Превью импорта. */
export type ImportPreview = {
  /** Формат файла. */
  format: ImportFormat;
  /** Количество сущностей по kind. */
  entityCounts: Record<ExportEntityKind, number>;
  /** Потенциальные конфликты. */
  conflicts: ImportConflict[];
  /** Общее количество сущностей. */
  totalEntities: number;
};

/** Результат импорта. */
export type ImportResult = {
  /** Успешно импортировано. */
  successCount: number;
  /** Пропущено (конфликты). */
  skippedCount: number;
  /** Ошибки. */
  errors: string[];
};
