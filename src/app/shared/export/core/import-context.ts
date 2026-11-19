/**
 * Контекст импорта.
 *
 * @remarks
 * Содержит данные файла импорта, формат и распаршенные данные.
 */

import type { ImportFormat } from '../types';

/** Контекст импорта для pipeline. */
export type ImportContext = {
  /** Имя файла. */
  fileName: string;
  /** Формат импорта. */
  format: ImportFormat;
  /** Сырые данные файла. */
  raw: unknown;
  /** Распаршенные данные. */
  parsed: Record<string, unknown>[];
  /** Метаданные файла. */
  meta?: Record<string, unknown>;
};
