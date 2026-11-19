/**
 * Интерфейс FormatAdapter.
 *
 * @remarks
 * FormatAdapter знает, как обогащать и сериализовать данные для конкретного
 * формата (PDF, JSON). Реализации живут в `shared/export/formats/<format>/`.
 */

import type { ExportFormat, ExportOptions } from '../types';
import type { ExportContext, ExportResult } from './export-context';

/**
 * Адаптер формата для обогащения и сериализации данных.
 *
 * @typeParam T — тип результата сериализации (Blob, string, etc).
 */
export type FormatAdapter<T = ExportResult> = {
  /** Формат, который обрабатывает адаптер. */
  readonly format: ExportFormat;

  /**
   * Обогащает данные контекста специфичными для формата данными.
   * @param context — контекст экспорта.
   * @param options — опции экспорта.
   * @returns Обновлённый контекст с обогащёнными данными.
   */
  enrich(context: ExportContext, options: ExportOptions): ExportContext;

  /**
   * Сериализует обогащённые данные в результирующий формат.
   * @param context — обогащённый контекст экспорта.
   * @returns Результат сериализации.
   */
  serialize(context: ExportContext): T;
};
