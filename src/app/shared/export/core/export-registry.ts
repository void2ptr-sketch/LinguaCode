/**
 * Реестр EntityAdapters.
 *
 * @remarks
 * Позволяет регистрировать и находить адаптеры по kind.
 * Domain-agnostic — не знает о доменных моделях.
 */

import type { ExportEntityKind, ExportFormat } from '../types';
import type { EntityAdapter } from './entity-adapter';
import type { FormatAdapter } from './format-adapter';

/**
 * Реестр entity-адаптеров.
 *
 * @remarks
 * Используется pipeline'ом для поиска нужного адаптера по kind.
 * Adapters регистрируются в `entities/<slice>/export.adapter.ts`.
 */
export class ExportRegistry {
  private readonly entities = new Map<string, EntityAdapter<unknown>>();
  private readonly formats = new Map<ExportFormat, FormatAdapter>();

  /**
   * Регистрирует entity-адаптер.
   * @param adapter — адаптер для регистрации.
   */
  registerEntity<T>(adapter: EntityAdapter<T>): void {
    this.entities.set(adapter.kind, adapter as EntityAdapter<unknown>);
  }

  /**
   * Регистрирует format-адаптер.
   * @param adapter — адаптер для регистрации.
   */
  registerFormat(adapter: FormatAdapter): void {
    this.formats.set(adapter.format, adapter);
  }

  /**
   * Получает entity-адаптер по kind.
   * @param kind — kind сущности.
   * @returns Адаптер или undefined.
   */
  getEntity(kind: ExportEntityKind): EntityAdapter<unknown> | undefined {
    return this.entities.get(kind);
  }

  /**
   * Получает format-адаптер по формату.
   * @param format — формат экспорта.
   * @returns Адаптер или undefined.
   */
  getFormat(format: ExportFormat): FormatAdapter | undefined {
    return this.formats.get(format);
  }

  /**
   * Получает все зарегистрированные entity-адаптеры.
   */
  getAllEntities(): Map<string, EntityAdapter<unknown>> {
    return this.entities;
  }

  /**
   * Получает все зарегистрированные format-адаптеры.
   */
  getAllFormats(): Map<ExportFormat, FormatAdapter> {
    return this.formats;
  }
}
