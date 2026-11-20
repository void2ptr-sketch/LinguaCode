/**
 * Контекст экспорта.
 *
 * @remarks
 * Содержит все данные, необходимые для pipeline: извлечённые сущности,
 * опции, обогащённые данные и прогресс.
 */

import type {
  ExportEntityKind,
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ExportScope,
} from '../types';

/** Нормализованная сущность. */
export type NormalizedEntity = {
  /** ID сущности. */
  id: string;
  /** Kind сущности. */
  kind: ExportEntityKind;
  /** Данные сущности. */
  data: Record<string, unknown>;
};

/** Коллекция извлечённых сущностей по kind. */
export type ExtractedEntities = {
  cards: NormalizedEntity[];
  scenarios: NormalizedEntity[];
  lessons: NormalizedEntity[];
  programs: NormalizedEntity[];
  courses: NormalizedEntity[];
};

/**
 * Полные сущности-предки корневого узла.
 *
 * @remarks
 * Заполняется pipeline'ом из `allEntities` + `scope`. Используется только
 * JSON v3-трансформером; PDF читает `context.scope` и `context.entities`.
 */
export type ExportAncestors = {
  /** Курс-предок (для program/lesson/scenario/card root). */
  course?: NormalizedEntity;
  /** Программа-предок (для lesson/scenario/card root). */
  program?: NormalizedEntity;
  /** Урок-предок (для scenario/card root). */
  lesson?: NormalizedEntity;
  /** Сценарий-предок (для card root). */
  scenario?: NormalizedEntity;
};

/** Контекст экспорта для pipeline. */
export type ExportContext = {
  /** Kind экспортируемой сущности. */
  entityKind: ExportEntityKind;
  /** ID экспортируемой сущности. */
  entityId: string;
  /** Формат экспорта. */
  format: ExportFormat;
  /** Опции экспорта. */
  options: ExportOptions;
  /** Область экспорта (корневой узел + предки), если задана. */
  scope?: ExportScope;
  /** Полные сущности-предки (заполняется для JSON v3). */
  ancestors: ExportAncestors;
  /** Извлечённые сущности (dependency closure). */
  entities: ExtractedEntities;
  /** Обогащённые данные (заполняется FormatAdapter.enrich). */
  enriched: Record<string, unknown>;
  /** Текущий прогресс. */
  progress: ExportProgress;
};
