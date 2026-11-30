/**
 * Интерфейс FormatAdapter.
 *
 * @remarks
 * FormatAdapter знает, как обогащать и сериализовать данные для конкретного
 * формата (PDF, JSON). Реализации живут в `shared/export/formats/<format>/`.
 */

import type { ExportFormat, ExportOptions, ExportResult } from '../types';
import type { ExportContext } from './export-context';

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
   * @returns Обогащённые данные для сериализации.
   */
  enrich(context: ExportContext, options: ExportOptions): Record<string, unknown>;

  /**
   * Сериализует обогащённые данные в результирующий формат.
   * @param enriched — обогащённые данные из enrich().
   * @param generationOptions — опции генерации (для PDF: шрифт и др.).
   * @returns Результат сериализации.
   */
  serialize(enriched: Record<string, unknown>, generationOptions?: Record<string, unknown>): T;
};
