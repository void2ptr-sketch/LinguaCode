/**
 * Типы для подсистемы импорта.
 *
 * @remarks
 * Domain-agnostic типы: формат, результат, превью, конфликт.
 */

import type { ExportEntityKind } from './export.types';

/** Формат импорта. */
export type ImportFormat = 'json';

/** Версия формата импорта. */
export type ImportFormatVersion = 4 | 5;

/** Режим импорта: создание нового курса или attach к выбранному узлу. */
export type ImportMode = 'attach' | 'create-new-course';

/**
 * Целевой узел для attach-импорта.
 *
 * @remarks
 * `course` означает создание нового курса (target не отправляется).
 * Для `program`/`lesson`/`scenario`/`card` заполняются ID цепочки предков;
 * backend использует ближайшего предка как parent.
 */
export type ImportTarget = {
  /** Kind импортируемого корня. */
  kind: ExportEntityKind;
  /** ID целевого узла (для course — ID курса, для attach — ID родителя). */
  id?: string;
  /** ID курса-предка. */
  courseId?: string;
  /** ID программы-предка. */
  programId?: string;
  /** ID урока-предка. */
  lessonId?: string;
  /** ID сценария-предка (для card-root). */
  scenarioId?: string;
};

/**
 * Нефатальное предупреждение импорта.
 *
 * @remarks
 * Коды адаптера v4: `LANGUAGE_PAIR_UNRESOLVED`, `EXTERNAL_REFERENCES_IGNORED`,
 * `DETACHED_ROOT`, `CRITERIA_POLICY_APPLIED`, `PREREQUISITE_REFS_DROPPED`.
 */
export type ImportWarning = {
  /** Машиночитаемый код (например, `LANGUAGE_PAIR_UNRESOLVED`). */
  code: string;
  /** Человекочитаемое сообщение. */
  message: string;
  /** Путь до узла в пакете. */
  path?: string;
  /** Ключ узла (`ref`). */
  nodeKey?: string;
};

/** Статистика импорта из backend. */
export type ImportStats = {
  courses?: number;
  programs?: number;
  lessons?: number;
  scenarios?: number;
  cards?: number;
  totalNodes?: number;
  detachedSkipped?: number;
  detachedCardsSkipped?: number;
  warningsCount?: number;
};

/** Созданный узел, возвращённый backend. */
export type ImportCreatedNode = {
  key?: string;
  type?: string;
  id?: number;
  slug?: string;
  parentId?: number;
  order?: number;
};

/** Созданные узлы, сгруппированные по типу. */
export type ImportCreated = {
  course?: ImportCreatedNode;
  programs?: ImportCreatedNode[];
  lessons?: ImportCreatedNode[];
  scenarios?: ImportCreatedNode[];
  cards?: ImportCreatedNode[];
};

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
  /** Версия CourseBundle (для v4 — 4). */
  version?: number;
  /** Kind корневого узла пакета. */
  rootKind?: ExportEntityKind;
  /** Заголовок корневого узла пакета. */
  rootTitle?: string;
  /** Целевой узел attach-импорта (нет для создания курса). */
  target?: ImportTarget;
  /** Режим импорта. */
  mode?: ImportMode;
  /** Предупреждения backend/адаптера. */
  warnings?: ImportWarning[];
  /** Статистика импорта. */
  stats?: ImportStats;
  /** Был ли это dry-run. */
  dryRun?: boolean;
  /** Корень помечен detached — импорт будет пропущен. */
  detached?: boolean;
  /** Размер исходного файла в байтах. */
  fileSize?: number;
};

/** Результат импорта. */
export type ImportResult = {
  /** Успешно импортировано. */
  successCount: number;
  /** Пропущено (конфликты/detached). */
  skippedCount: number;
  /** Ошибки. */
  errors: string[];
  /** ID созданного корневого узла. */
  rootId?: number;
  /** Тип созданного корневого узла. */
  rootType?: string;
  /** Созданные узлы (для refresh/reveal). */
  created?: ImportCreated;
  /** Предупреждения импорта. */
  warnings?: ImportWarning[];
  /** Статистика импорта. */
  stats?: ImportStats;
  /** Был ли это dry-run. */
  dryRun?: boolean;
};
