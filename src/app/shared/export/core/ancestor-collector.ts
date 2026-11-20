/**
 * Сбор полных сущностей-предков для node-scoped экспорта.
 *
 * @remarks
 * Предки резолвятся из `allEntities` по parent-ref полям корневой сущности
 * (`courseId`, `programId`, `lessonId`, `scenarioId`) с fallback на
 * `scope.ancestors`. Если обязательный предок не найден — бросается
 * {@link ExportAncestorMissingError}; частичный пакет не создаётся.
 *
 * Предки нормализуются по той же конвенции, что и v2-обёртки: избыточные
 * parent-ref и вложенные коллекции (`course.programs`, `program.lessons`)
 * удаляются — цепочка родителей явно лежит в `scope.path`/`root`.
 */

import type { ExportEntityKind, ExportScope } from '../types';
import type { ExportAncestors, NormalizedEntity } from './export-context';

/** Ошибка отсутствия обязательного предка при node-scoped экспорте. */
export class ExportAncestorMissingError extends Error {
  /** Kind отсутствующего предка. */
  readonly kind: ExportEntityKind;
  /** ID отсутствующего предка (может быть пустым, если ID не разрешён). */
  readonly id: string;
  /** Kind корневой сущности. */
  readonly rootKind: ExportEntityKind;
  /** ID корневой сущности. */
  readonly rootId: string;

  constructor(params: {
    kind: ExportEntityKind;
    id: string;
    rootKind: ExportEntityKind;
    rootId: string;
  }) {
    super(
      `Missing ancestor ${params.kind}(${params.id || 'unknown'}) for ` +
        `${params.rootKind}(${params.rootId})`,
    );
    this.name = 'ExportAncestorMissingError';
    this.kind = params.kind;
    this.id = params.id;
    this.rootKind = params.rootKind;
    this.rootId = params.rootId;
    Object.setPrototypeOf(this, ExportAncestorMissingError.prototype);
  }
}

/** Сырые данные сущности. */
type EntityData = Record<string, unknown>;

/**
 * Собирает полных предков для указанного корня.
 *
 * @param entityKind — kind корневой сущности.
 * @param entityId — ID корневой сущности.
 * @param allEntities — загруженные сущности по kind.
 * @param scope — область экспорта (fallback для ID предков).
 * @returns Нормализованные сущности-предки (без root).
 * @throws {ExportAncestorMissingError} Если обязательный предок не найден.
 */
export function collectAncestorEntities(
  entityKind: ExportEntityKind,
  entityId: string,
  allEntities: Record<string, readonly unknown[]>,
  scope?: ExportScope,
): ExportAncestors {
  if (entityKind === 'course') {
    return {};
  }

  const root = findEntity(allEntities, entityKind, entityId);
  const rootData = root ?? {};
  const ancestors: ExportAncestors = {};

  switch (entityKind) {
    case 'program': {
      const courseId = resolveId(rootData['courseId'], scope?.ancestors?.course?.id);
      const course = requireEntity(allEntities, 'course', courseId, entityKind, entityId);
      ancestors.course = normalizeCourse(course);
      break;
    }

    case 'lesson': {
      const programId = resolveId(rootData['programId'], scope?.ancestors?.program?.id);
      const program = requireEntity(allEntities, 'program', programId, entityKind, entityId);
      ancestors.program = normalizeProgram(program);

      const courseId = resolveId(program['courseId'], scope?.ancestors?.course?.id);
      const course = requireEntity(allEntities, 'course', courseId, entityKind, entityId);
      ancestors.course = normalizeCourse(course);
      break;
    }

    case 'scenario': {
      const lessonId = resolveId(rootData['lessonId'], scope?.ancestors?.lesson?.id);
      const lesson = requireEntity(allEntities, 'lesson', lessonId, entityKind, entityId);
      ancestors.lesson = normalizeLesson(lesson);

      const programId = resolveId(lesson['programId'], scope?.ancestors?.program?.id);
      const program = requireEntity(allEntities, 'program', programId, entityKind, entityId);
      ancestors.program = normalizeProgram(program);

      const courseId = resolveId(program['courseId'], scope?.ancestors?.course?.id);
      const course = requireEntity(allEntities, 'course', courseId, entityKind, entityId);
      ancestors.course = normalizeCourse(course);
      break;
    }

    case 'card': {
      const scenarioId = resolveId(rootData['scenarioId'], scope?.ancestors?.scenario?.id);
      const scenario = requireEntity(allEntities, 'scenario', scenarioId, entityKind, entityId);
      ancestors.scenario = normalizeScenario(scenario);

      const lessonId = resolveId(scenario['lessonId'], scope?.ancestors?.lesson?.id);
      const lesson = requireEntity(allEntities, 'lesson', lessonId, entityKind, entityId);
      ancestors.lesson = normalizeLesson(lesson);

      const programId = resolveId(lesson['programId'], scope?.ancestors?.program?.id);
      const program = requireEntity(allEntities, 'program', programId, entityKind, entityId);
      ancestors.program = normalizeProgram(program);

      const courseId = resolveId(program['courseId'], scope?.ancestors?.course?.id);
      const course = requireEntity(allEntities, 'course', courseId, entityKind, entityId);
      ancestors.course = normalizeCourse(course);
      break;
    }

    default:
      break;
  }

  return ancestors;
}

/** Находит сущность по ID в коллекции указанного kind. */
function findEntity(
  allEntities: Record<string, readonly unknown[]>,
  kind: ExportEntityKind,
  id: string,
): EntityData | undefined {
  if (!id) return undefined;
  const collection = allEntities[kind] ?? [];
  for (const entity of collection) {
    if (!entity || typeof entity !== 'object') continue;
    const data = entity as EntityData;
    if (String(data['id']) === id) {
      return data;
    }
  }
  return undefined;
}

/** Возвращает сущность или бросает ExportAncestorMissingError. */
function requireEntity(
  allEntities: Record<string, readonly unknown[]>,
  kind: ExportEntityKind,
  id: string,
  rootKind: ExportEntityKind,
  rootId: string,
): EntityData {
  const entity = findEntity(allEntities, kind, id);
  if (!entity) {
    throw new ExportAncestorMissingError({ kind, id, rootKind, rootId });
  }
  return entity;
}

/** Резолвит ID: сначала parent-ref сущности, затем scope.ancestors. */
function resolveId(explicit: unknown, fallback: string | undefined): string {
  if (explicit !== undefined && explicit !== null && String(explicit).length > 0) {
    return String(explicit);
  }
  return fallback ?? '';
}

/** Копирует объект без указанных полей. */
function stripFields(data: EntityData, keys: readonly string[]): EntityData {
  const result: EntityData = { ...data };
  for (const key of keys) {
    delete result[key];
  }
  return result;
}

/** Нормализует ancestor course: верхнеуровневый, без вложенных коллекций. */
function normalizeCourse(course: EntityData): NormalizedEntity {
  const data = stripFields(course, ['programs', 'lessons']);
  return { id: String(data['id']), kind: 'course', data };
}

/** Нормализует ancestor program: без `lessons` и `courseId`. */
function normalizeProgram(program: EntityData): NormalizedEntity {
  const data = stripFields(program, ['lessons', 'courseId']);
  return { id: String(data['id']), kind: 'program', data };
}

/** Нормализует ancestor lesson: без `programId`/`courseId`. */
function normalizeLesson(lesson: EntityData): NormalizedEntity {
  const data = stripFields(lesson, ['programId', 'courseId']);
  return { id: String(data['id']), kind: 'lesson', data };
}

/** Нормализует ancestor scenario: без `lessonId`/`courseId`/`programId`. */
function normalizeScenario(scenario: EntityData): NormalizedEntity {
  const data = stripFields(scenario, ['lessonId', 'courseId', 'programId']);
  return { id: String(data['id']), kind: 'scenario', data };
}
