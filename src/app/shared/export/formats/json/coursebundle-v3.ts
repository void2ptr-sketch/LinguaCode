/**
 * Transformer: Normalized entities → node-scoped CourseBundle v3.
 *
 * @remarks
 * Собирает самодостаточный пакет для выбранного узла:
 * - root + все потомки из `entities`;
 * - полная цепочка предков из `ancestors`;
 * - пересобранные ID-массивы (course.programIds → program.lessonIds →
 *   lesson.scenarioIds → scenario.cardSource.cardIds);
 * - непрерывный `order` + исходный `sourceOrder`;
 * - `externalReferences` для ссылок за пределы поддерева;
 * - `detachedCards` для card-root под criteria-сценарием.
 */

import type {
  CardBundle,
  CourseBundleExternalReference,
  CourseBundleRoot,
  CourseBundleScope,
  CourseBundleScopePathEntry,
  CourseBundleStats,
  CourseBundleV3,
  LessonBundle,
  ProgramBundle,
  ScenarioBundle,
} from '../../../../entities/course/utils/course-bundle.types';
import type { Course } from '../../../../entities/course/model';
import type { CardIndexMetaOverride } from '../../../../entities/card/model';
import type {
  ExportAncestors,
  ExtractedEntities,
  NormalizedEntity,
} from '../../core/export-context';
import type { ExportEntityKind, ExportScope } from '../../types';
import { orderEntitiesByIds, sameEntityId, toStringIds } from '../../core/entity-ordering';
import { ExportAncestorMissingError } from '../../core/ancestor-collector';

/** Опции трансформации в v3. */
export type TransformToV3Options = {
  /** ID автора экспорта (fallback — `course.authorId`). */
  sourceAuthorId?: string;
};

/** Kind предка (card не может быть предком). */
type AncestorKind = 'course' | 'program' | 'lesson' | 'scenario';

/** Сырые данные сущности. */
type EntityData = Record<string, unknown>;

/**
 * Преобразует извлечённые сущности и предков в CourseBundle v3.
 *
 * @param entities — root + потомки (без предков).
 * @param ancestors — полные сущности-предки.
 * @param scope — область экспорта (fallback для названий/ID).
 * @param entityKind — kind корневого узла.
 * @param entityId — ID корневого узла.
 * @param options — опции трансформации.
 * @returns CourseBundle v3.
 */
export function transformToV3(
  entities: ExtractedEntities,
  ancestors: ExportAncestors,
  scope: ExportScope | undefined,
  entityKind: ExportEntityKind,
  entityId: string,
  options: TransformToV3Options = {},
): CourseBundleV3 {
  const rootEntity = findRootEntity(entities, entityKind, entityId);
  if (!rootEntity) {
    throw new Error(`Root ${entityKind}(${entityId}) is required for v3 export`);
  }

  const rootData = rootEntity.data;
  const rootTitle = resolveTitle(rootData, scope?.title, entityId);

  const ancestorByKind: Partial<Record<AncestorKind, NormalizedEntity>> = {
    course: ancestors.course,
    program: ancestors.program,
    lesson: ancestors.lesson,
    scenario: ancestors.scenario,
  };

  const requireAncestor = (kind: AncestorKind): NormalizedEntity => {
    const found = ancestorByKind[kind];
    if (!found) {
      const id = scope?.ancestors?.[kind]?.id ?? '';
      throw new ExportAncestorMissingError({ kind, id, rootKind: entityKind, rootId: entityId });
    }
    return found;
  };

  // ── Course: root или предок ──────────────────────────────────────────
  const courseEntity = entityKind === 'course' ? rootEntity : requireAncestor('course');
  const courseData = courseEntity.data;
  const courseId = String(courseData['id']);

  // ── Цепочка предков и координаты root ────────────────────────────────
  const programEntity =
    entityKind === 'program'
      ? rootEntity
      : entityKind === 'course'
        ? undefined
        : requireAncestor('program');
  const lessonEntity =
    entityKind === 'lesson'
      ? rootEntity
      : entityKind === 'scenario' || entityKind === 'card'
        ? requireAncestor('lesson')
        : undefined;
  const scenarioEntity =
    entityKind === 'scenario'
      ? rootEntity
      : entityKind === 'card'
        ? requireAncestor('scenario')
        : undefined;

  const programId = programEntity ? String(programEntity.id) : undefined;
  const lessonId = lessonEntity ? String(lessonEntity.id) : undefined;
  const scenarioId = scenarioEntity ? String(scenarioEntity.id) : undefined;

  const parentScenarioMode = scenarioEntity
    ? (scenarioEntity.data['cardSource'] as EntityData | undefined)?.['mode']
    : undefined;
  const detached = entityKind === 'card' && parentScenarioMode === 'criteria';

  const path: CourseBundleScopePathEntry[] = [
    { kind: 'course', id: courseId, title: resolveTitle(courseData, undefined, courseId) },
  ];
  if (programEntity) {
    path.push({
      kind: 'program',
      id: String(programEntity.id),
      title: resolveTitle(programEntity.data, undefined, programEntity.id),
    });
  }
  if (lessonEntity) {
    path.push({
      kind: 'lesson',
      id: String(lessonEntity.id),
      title: resolveTitle(lessonEntity.data, undefined, lessonEntity.id),
    });
  }
  if (scenarioEntity) {
    path.push({
      kind: 'scenario',
      id: String(scenarioEntity.id),
      title: resolveTitle(scenarioEntity.data, undefined, scenarioEntity.id),
    });
  }
  if (entityKind === 'card') {
    path.push({ kind: 'card', id: String(entityId), title: rootTitle });
  }

  const bundleScope: CourseBundleScope = {
    kind: entityKind,
    id: String(entityId),
    title: rootTitle,
    path,
    ancestors: path.slice(0, -1),
  };
  if (entityKind === 'card') {
    bundleScope.cardAttachment = detached ? 'detached' : 'cardSource';
  }

  const root: CourseBundleRoot = {
    kind: entityKind,
    id: String(entityId),
    title: rootTitle,
    courseId,
  };
  if (programId) root.programId = programId;
  if (lessonId) root.lessonId = lessonId;
  if (scenarioId) root.scenarioId = scenarioId;
  if (detached) root.detached = true;

  // ── Индексы сущностей ────────────────────────────────────────────────
  const cardMap = buildMap(entities.cards);

  const externalReferences: CourseBundleExternalReference[] = [];
  const externalKeys = new Set<string>();
  const addExternalReference = (ref: CourseBundleExternalReference): void => {
    const key = `${ref.relation}:${ref.kind}:${ref.id}:${ref.fromId}`;
    if (externalKeys.has(key)) return;
    externalKeys.add(key);
    externalReferences.push(ref);
  };

  const embeddedCardIds = new Set<string>();
  const cardIndexMeta: Record<string, CardIndexMetaOverride> = {};
  const detachedCards: CardBundle[] = [];

  const normalizeCardMeta = (cardData: EntityData): CardIndexMetaOverride => {
    const sourceMeta = (cardData['meta'] as CardIndexMetaOverride | undefined) ?? {};
    const lexeme = cardData['promptLexeme'] as EntityData | undefined;
    const pinyin =
      sourceMeta.pinyin ?? (typeof lexeme?.['pinyin'] === 'string' ? lexeme['pinyin'] : null);
    const tones =
      sourceMeta.tones ??
      (Array.isArray(lexeme?.['tones'])
        ? (lexeme['tones'] as CardIndexMetaOverride['tones'])
        : null);
    return { ...sourceMeta, pinyin: pinyin ?? null, tones: tones ?? null };
  };

  const buildCardBundle = (
    cardEntity: NormalizedEntity,
    order: number,
    sourceOrder: number,
  ): CardBundle => {
    const cardData = cardEntity.data;
    const meta = normalizeCardMeta(cardData);
    cardIndexMeta[String(cardEntity.id)] = meta;
    embeddedCardIds.add(String(cardEntity.id));

    const cardWithoutRefs = omit(cardData, [
      'courseId',
      'lessonId',
      'scenarioId',
      'programId',
      'meta',
    ]);
    cardWithoutRefs['id'] = String(cardEntity.id);
    // entity.order всегда равен wrapper order; исходный порядок — в sourceOrder.
    cardWithoutRefs['order'] = order;

    return {
      card: cardWithoutRefs as CardBundle['card'],
      order,
      sourceOrder,
      meta,
    };
  };

  const buildScenarioBundle = (
    currentScenario: NormalizedEntity,
    order: number,
    sourceOrder: number,
  ): ScenarioBundle => {
    const scenarioData = currentScenario.data;
    const cardSource = normalizeCardSource(scenarioData['cardSource']);
    const mode = cardSource['mode'];
    const isCriteria = mode === 'criteria';
    // Любой не-criteria сценарий трактуем как статический: если backend не
    // прислал `mode`/`cardIds`, состав всё равно пересобирается из карточек,
    // найденных по `card.scenarioId`, и не теряется.
    const isStatic = !isCriteria;

    let nextCardSource: EntityData = cardSource;
    const cards: CardBundle[] = [];

    if (entityKind === 'card') {
      const cardEntity = rootEntity;
      if (isCriteria) {
        // Карточка не меняет criteria-определение сценария.
        detachedCards.push(buildCardBundle(cardEntity, 0, asNumber(cardEntity.data['order']) ?? 0));
      } else {
        nextCardSource = {
          ...cardSource,
          mode: typeof mode === 'string' ? mode : 'fixed',
          cardIds: [String(entityId)],
        };
        cards.push(buildCardBundle(cardEntity, 0, asNumber(cardEntity.data['order']) ?? 0));
      }
    } else if (!isCriteria) {
      const preferredIds = asStringArray(cardSource['cardIds']);
      const candidateCards = entities.cards.filter(
        (card) =>
          preferredIds.includes(String(card.id)) ||
          (card.data['scenarioId'] !== undefined &&
            sameEntityId(card.data['scenarioId'], currentScenario.id)),
      );
      const orderedCards = orderEntitiesByIds(candidateCards, preferredIds);

      const cardIds: string[] = [];
      for (const card of orderedCards) {
        cardIds.push(String(card.id));
        if (embeddedCardIds.has(String(card.id))) continue;
        const index = cards.length;
        cards.push(buildCardBundle(card, index, asNumber(card.data['order']) ?? index));
      }

      // Ссылки на карточки вне поддерева удаляются из авторитетного массива
      // и фиксируются как externalReferences.
      for (const id of preferredIds) {
        if (!cardMap.has(String(id))) {
          addExternalReference({
            kind: 'card',
            id,
            relation: 'cardUsedByScenario',
            fromId: currentScenario.id,
          });
        }
      }

      if (isStatic) {
        nextCardSource = {
          ...cardSource,
          mode: typeof mode === 'string' ? mode : 'fixed',
          cardIds,
        };
      }
    }

    const scenarioWithoutRefs = omit(scenarioData, ['lessonId', 'courseId', 'programId']);
    scenarioWithoutRefs['id'] = String(currentScenario.id);
    scenarioWithoutRefs['cardSource'] = nextCardSource;
    scenarioWithoutRefs['order'] = order;

    return {
      scenario: scenarioWithoutRefs as ScenarioBundle['scenario'],
      order,
      sourceOrder,
      cards,
    };
  };

  const buildLessonBundle = (
    currentLesson: NormalizedEntity,
    order: number,
    sourceOrder: number,
  ): LessonBundle => {
    const lessonData = currentLesson.data;

    let scenarioEntities: NormalizedEntity[];
    if (entityKind === 'scenario' || entityKind === 'card') {
      scenarioEntities = scenarioEntity ? [scenarioEntity] : [];
    } else {
      const preferredIds = asStringArray(lessonData['scenarioIds']);
      const candidateScenarios = entities.scenarios.filter(
        (scenario) =>
          preferredIds.includes(String(scenario.id)) ||
          (scenario.data['lessonId'] !== undefined &&
            sameEntityId(scenario.data['lessonId'], currentLesson.id)),
      );
      scenarioEntities = orderEntitiesByIds(candidateScenarios, preferredIds);
    }

    const scenarios: ScenarioBundle[] = scenarioEntities.map((scenario, index) =>
      buildScenarioBundle(scenario, index, asNumber(scenario.data['order']) ?? index),
    );

    const lessonWithoutRefs = omit(lessonData, ['programId', 'courseId']);
    lessonWithoutRefs['id'] = String(currentLesson.id);
    lessonWithoutRefs['scenarioIds'] = scenarios.map((bundle) => bundle.scenario.id);
    lessonWithoutRefs['order'] = order;

    // Prerequisites вне поддерева → externalReferences.
    const includedLessonIds = new Set(
      (entityKind === 'scenario' || entityKind === 'card'
        ? [currentLesson.id]
        : entities.lessons.map((lesson) => lesson.id)
      ).map((id) => String(id)),
    );
    const prerequisiteIds = asStringArray(lessonData['prerequisiteLessonIds']);
    const keptPrerequisites: string[] = [];
    for (const id of prerequisiteIds) {
      if (includedLessonIds.has(String(id))) {
        keptPrerequisites.push(id);
      } else {
        addExternalReference({
          kind: 'lesson',
          id,
          relation: 'prerequisiteLesson',
          fromId: currentLesson.id,
        });
      }
    }
    lessonWithoutRefs['prerequisiteLessonIds'] = keptPrerequisites;

    return {
      lesson: lessonWithoutRefs as LessonBundle['lesson'],
      order,
      sourceOrder,
      scenarios,
    };
  };

  const courseProgramIds = asStringArray(courseData['programIds']);
  const candidatePrograms = entities.programs.filter(
    (program) =>
      courseProgramIds.includes(String(program.id)) ||
      program.data['courseId'] == null ||
      sameEntityId(program.data['courseId'], courseId),
  );

  const includedPrograms: NormalizedEntity[] =
    entityKind === 'course'
      ? orderEntitiesByIds(candidatePrograms, courseProgramIds)
      : programEntity
        ? [programEntity]
        : [];

  const includedProgramIds = new Set(includedPrograms.map((program) => String(program.id)));

  const buildProgramBundle = (
    currentProgram: NormalizedEntity,
    order: number,
    sourceOrder: number,
  ): ProgramBundle => {
    const programData = currentProgram.data;

    let lessonEntities: NormalizedEntity[];
    if (entityKind === 'lesson') {
      lessonEntities = lessonEntity ? [lessonEntity] : [];
    } else if (entityKind === 'scenario' || entityKind === 'card') {
      lessonEntities = lessonEntity ? [lessonEntity] : [];
    } else {
      const preferredIds = asStringArray(programData['lessonIds']);
      const candidateLessons = entities.lessons.filter(
        (lesson) =>
          preferredIds.includes(String(lesson.id)) ||
          (lesson.data['programId'] !== undefined &&
            sameEntityId(lesson.data['programId'], currentProgram.id)),
      );
      lessonEntities = orderEntitiesByIds(candidateLessons, preferredIds);
    }

    const lessons: LessonBundle[] = lessonEntities.map((lesson, index) =>
      buildLessonBundle(lesson, index, asNumber(lesson.data['order']) ?? index),
    );

    const programWithoutRefs = omit(programData, ['courseId', 'lessons']);
    programWithoutRefs['id'] = String(currentProgram.id);
    programWithoutRefs['lessonIds'] = lessons.map((bundle) => bundle.lesson.id);
    programWithoutRefs['order'] = order;

    // Prerequisites вне поддерева → externalReferences.
    const prerequisiteIds = asStringArray(programData['prerequisiteProgramIds']);
    const keptPrerequisites: string[] = [];
    for (const id of prerequisiteIds) {
      if (includedProgramIds.has(String(id))) {
        keptPrerequisites.push(id);
      } else {
        addExternalReference({
          kind: 'program',
          id,
          relation: 'prerequisiteProgram',
          fromId: currentProgram.id,
        });
      }
    }
    programWithoutRefs['prerequisiteProgramIds'] = keptPrerequisites;

    return {
      program: programWithoutRefs as ProgramBundle['program'],
      order,
      sourceOrder,
      lessons,
    };
  };

  const programs: ProgramBundle[] = includedPrograms.map((program, index) =>
    buildProgramBundle(program, index, asNumber(program.data['order']) ?? index),
  );

  // course.programIds пересобирается из включённого набора.
  const course = omit(courseData, ['programs', 'lessons']);
  course['id'] = String(courseEntity.id);
  course['programIds'] = includedPrograms.map((program) => String(program.id));

  const stats: CourseBundleStats = {
    programs: programs.length,
    lessons: programs.reduce((sum, program) => sum + program.lessons.length, 0),
    scenarios: programs.reduce(
      (sum, program) =>
        sum + program.lessons.reduce((lessonSum, lesson) => lessonSum + lesson.scenarios.length, 0),
      0,
    ),
    cards: embeddedCardIds.size,
  };

  const sourceAuthorId = options.sourceAuthorId ?? asString(courseData['authorId']);

  const bundle: CourseBundleV3 = {
    formatVersion: 3,
    exportedAt: new Date().toISOString(),
    scope: bundleScope,
    root,
    course: course as Course,
    programs,
    cardIndexMeta,
    externalReferences,
    stats,
  };

  if (sourceAuthorId !== undefined) {
    bundle.sourceAuthorId = sourceAuthorId;
  }
  if (entityKind === 'card' && detachedCards.length > 0) {
    bundle.detachedCards = detachedCards;
  }

  return bundle;
}

/** Возвращает список сущностей по kind. */
function listFor(entities: ExtractedEntities, kind: ExportEntityKind): NormalizedEntity[] {
  switch (kind) {
    case 'card':
      return entities.cards;
    case 'scenario':
      return entities.scenarios;
    case 'lesson':
      return entities.lessons;
    case 'program':
      return entities.programs;
    case 'course':
      return entities.courses;
  }
}

/** Находит корневую сущность в извлечённой коллекции. */
function findRootEntity(
  entities: ExtractedEntities,
  kind: ExportEntityKind,
  id: string,
): NormalizedEntity | undefined {
  return listFor(entities, kind).find((entity) => sameEntityId(entity.id, id));
}

/** Строит маппинг id → NormalizedEntity. */
function buildMap(entities: NormalizedEntity[]): Map<string, NormalizedEntity> {
  const map = new Map<string, NormalizedEntity>();
  for (const entity of entities) {
    map.set(String(entity.id), entity);
  }
  return map;
}

/** Копирует объект без указанных полей. */
function omit(data: EntityData, keys: readonly string[]): EntityData {
  const result: EntityData = { ...data };
  for (const key of keys) {
    delete result[key];
  }
  return result;
}

/** Извлекает непустую строку (числовые backend-ID приводятся к строке). */
function asString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value.length > 0 ? value : undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

/**
 * Извлекает массив строк.
 *
 * @remarks
 * Поддерживает массив, JSON-строку и comma-separated строку — backend может
 * прислать ID-массив в любом из этих видов. Числовые ID приводятся к строке.
 */
function asStringArray(value: unknown): string[] {
  return toStringIds(value);
}

/**
 * Приводит `cardSource` к объекту.
 *
 * @remarks
 * `ScenarioExport` (OpenAPI) типизирует `cardSource` как строку (JSON).
 * Без нормализации `mode`/`cardIds` не читаются и карточки теряются.
 */
function normalizeCardSource(value: unknown): EntityData {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        return parsed as EntityData;
      }
      if (typeof parsed === 'string') {
        return { mode: parsed };
      }
    } catch {
      // Не JSON — возможно, backend прислал просто режим ('fixed'/'criteria').
    }

    if (trimmed === 'fixed' || trimmed === 'criteria' || trimmed === 'snapshot') {
      return { mode: trimmed };
    }

    return { mode: 'fixed', cardIds: [] };
  }

  if (value && typeof value === 'object') {
    return value as EntityData;
  }

  return { mode: 'fixed', cardIds: [] };
}

/** Извлекает число. */
function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Резолвит название: data.title → fallback → id. */
function resolveTitle(data: EntityData, fallback: string | undefined, id: string): string {
  const title = asString(data['title']);
  if (title) return title;
  if (fallback) return fallback;
  return id;
}
