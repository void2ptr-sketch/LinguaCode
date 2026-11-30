/**
 * Интерфейс EntityAdapter.
 *
 * @remarks
 * Adapters живут в `entities/<slice>/export.adapter.ts` — они знают о доменных
 * моделях. Это mapping-слой, допустимый в FSD.
 */

import type { ExportEntityKind } from '../types';
import type { ExtractedEntities, NormalizedEntity } from './export-context';

/**
 * Адаптер для извлечения и нормализации доменной сущности.
 *
 * @typeParam T — тип доменной сущности (Course, Program, Lesson, Scenario, Card).
 */
export type EntityAdapter<T> = {
  /** Kind сущности, которую обрабатывает адаптер. */
  readonly kind: ExportEntityKind;

  /**
   * Извлекает сущность(и) по ID.
   * @param id — ID корневой сущности.
   * @param allEntities — все сущности для поиска.
   * @returns Извлечённая сущность или массив.
   */
  extract(id: string, allEntities: Record<ExportEntityKind, unknown>): T | T[];

  /**
   * Нормализует сущность в единый формат.
   * @param entity — доменная сущность.
   * @returns Нормализованная сущность.
   */
  normalize(entity: T): NormalizedEntity;

  /**
   * Собирает замыкание зависимостей (рекурсивно подтягивает связанные сущности).
   * @param id — ID корневой сущности.
   * @param allEntities — все сущности для поиска.
   * @returns Полная коллекция зависимых сущностей.
   */
  collectDependencyClosure(
    id: string,
    allEntities: Record<ExportEntityKind, unknown>,
  ): ExtractedEntities;
};
