/**
 * Transformer: Normalized entities → ID-less CourseBundle v4.
 *
 * @remarks
 * Строит вложенное дерево `course.programs[].lessons[].scenarios[].cards[]`
 * без ID базы. Иерархия выражается структурой, связи — file-local `ref`.
 *
 * Ключевые отличия от v3:
 * - нет `id`, `courseId`, `programId`, `lessonId`, `scenarioId`, `*Ids`,
 *   `languagePairId`, `authorId`;
 * - `ref` вычисляется из позиции (`p0`, `p0/l2`, `p0/l2/s1`, `p0/l2/s1/c0`);
 * - `prerequisiteRefs` вместо ID-массивов;
 * - `cardSource` не содержит списка карточек (источник истины — `cards[]`);
 * - `criteria` санитизирован и всегда `resolvable: false`.
 */

import type { ContentLanguage } from '../../../../entities/card/model';
import type {
  CardCriteriaV4,
  CardIndexMetaV4,
  CardNodeV4,
  CourseBundleRootV4,
  CourseBundleScopePathEntryV4,
  CourseBundleScopeV4,
  CourseBundleStatsV4,
  CourseBundleV4,
  CourseNodeV4,
  ExternalReferenceV4,
  LanguagePairV4,
  LessonNodeV4,
  ProgramNodeV4,
  ScenarioCardSourceV4,
  ScenarioNodeV4,
} from '../../../../entities/course/utils/course-bundle.types';
import type {
  ExportAncestors,
  ExtractedEntities,
  NormalizedEntity,
} from '../../core/export-context';
import type { ExportEntityKind, ExportScope } from '../../types';
import { orderEntitiesByIds, sameEntityId, toStringIds } from '../../core/entity-ordering';
import { ExportAncestorMissingError } from '../../core/ancestor-collector';

/** Опции трансформации в v4. */
export type TransformToV4Options = {
  /** Логин автора экспорта (fallback — `course.authorId`). */
  sourceAuthorId?: string;
};

/** Kind предка (card не может быть предком). */
type AncestorKind = 'course' | 'program' | 'lesson' | 'scenario';

/** Сырые данные сущности. */
type EntityData = Record<string, unknown>;

/** Регулярка запрещённых ID-подобных ключей. */
const ID_FIELD_RE = /^id$|Id$/;

/**
 * Преобразует извлечённые сущности и предков в CourseBundle v4.
 *
 * @param entities — root + потомки (без предков).
 * @param ancestors — полные сущности-предки.
 * @param scope — область экспорта (fallback для названий/ID).
 * @param entityKind — kind корневого узла.
 * @param entityId — ID корневого узла.
 * @param options — опции трансформации.
 * @returns CourseBundle v4 без ID-полей.
 */
export function transformToV4(
  entities: ExtractedEntities,
  ancestors: ExportAncestors,
  scope: ExportScope | undefined,
  entityKind: ExportEntityKind,
  entityId: string,
  options: TransformToV4Options = {},
): CourseBundleV4 {
  const rootEntity = findRootEntity(entities, entityKind, entityId);
  if (!rootEntity) {
    throw new Error(`Root ${entityKind}(${entityId}) is required for v4 export`);
  }

  const rootTitle = resolveTitle(rootEntity.data, scope?.title, entityId);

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
  const courseRef = asString(courseData['ref']) ?? 'c0';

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

  const programRef = programEntity ? (asString(programEntity.data['ref']) ?? 'p0') : undefined;
  const lessonRef = lessonEntity
    ? (asString(lessonEntity.data['ref']) ?? `${programRef}/l0`)
    : undefined;
  const scenarioRef = scenarioEntity
    ? (asString(scenarioEntity.data['ref']) ?? `${lessonRef}/s0`)
    : undefined;

  const parentScenarioMode = scenarioEntity
    ? (scenarioEntity.data['cardSource'] as EntityData | undefined)?.['mode']
    : undefined;
  const detached = entityKind === 'card' && parentScenarioMode === 'criteria';
  const rootCardRef = entityKind === 'card' ? `${scenarioRef}/${detached ? 'd' : 'c'}0` : undefined;

  const rootRef =
    entityKind === 'course'
      ? courseRef
      : entityKind === 'program'
        ? programRef!
        : entityKind === 'lesson'
          ? lessonRef!
          : entityKind === 'scenario'
            ? scenarioRef!
            : rootCardRef!;

  // ── Индексы и карты ref ──────────────────────────────────────────────
  const cardMap = buildMap(entities.cards);
  const exportedCardSlugs = new Set(
    [...cardMap.values()]
      .map((card) => asString(card.data['slug']))
      .filter((slug): slug is string => Boolean(slug)),
  );
  const idToRef = new Map<string, string>();
  const programNodeByRawId = new Map<string, ProgramNodeV4>();
  const lessonNodeByRawId = new Map<string, LessonNodeV4>();

  const externalReferences: ExternalReferenceV4[] = [];
  const externalKeys = new Set<string>();
  const addExternalReference = (ref: ExternalReferenceV4): void => {
    const key = `${ref.relation}:${ref.kind}:${ref.title}:${ref.fromRef}`;
    if (externalKeys.has(key)) return;
    externalKeys.add(key);
    externalReferences.push(ref);
  };

  // ── Построение карточки ──────────────────────────────────────────────
  const buildCardNode = (cardEntity: NormalizedEntity, ref: string): CardNodeV4 => {
    const data = cardEntity.data;
    const node = omit(data, [
      'id',
      'courseId',
      'programId',
      'lessonId',
      'scenarioId',
      'authorId',
      'languagePairId',
      'order',
      'meta',
      'slug',
      'naturalKey',
      'ref',
      'placeholder',
    ]);

    node['ref'] = ref;
    const slug = asString(data['slug']);
    if (slug) node['slug'] = slug;
    const naturalKey = asString(data['naturalKey']);
    if (naturalKey) node['naturalKey'] = naturalKey;
    const authoringIdea = asString(data['authoringIdea']);
    if (authoringIdea) node['authoringIdea'] = authoringIdea;
    const ideaUpdatedAt = asString(data['ideaUpdatedAt']);
    if (ideaUpdatedAt) node['ideaUpdatedAt'] = ideaUpdatedAt;

    node['kind'] = asString(data['kind']) ?? 'select';
    node['title'] = asString(data['title']) ?? '';
    const appearance = data['appearance'];
    node['appearance'] =
      appearance && typeof appearance === 'object'
        ? appearance
        : { theme: 'azure-blue', fontSize: 'md' };
    node['meta'] = normalizeCardMeta(data);
    if (data['placeholder'] === true) node['placeholder'] = true;

    idToRef.set(String(cardEntity.id), ref);
    return node as CardNodeV4;
  };

  // ── Построение сценария ──────────────────────────────────────────────
  const buildScenarioWithCards = (
    scenarioEntityToBuild: NormalizedEntity,
    ref: string,
  ): ScenarioNodeV4 => {
    const data = scenarioEntityToBuild.data;
    const source = normalizeCardSource(data['cardSource']);
    const isCriteria = source['mode'] === 'criteria';

    const cards: CardNodeV4[] = [];

    if (entityKind === 'card') {
      if (isCriteria) {
        // Карточка не меняет criteria-определение сценария.
        cards.length = 0;
        buildDetachedCard(rootEntity, `${ref}/d0`);
      } else {
        cards.push(buildCardNode(rootEntity, `${ref}/c0`));
      }
    } else if (!isCriteria) {
      const preferredIds = asStringArray(source['cardIds']);
      const preferredIdSet = new Set(preferredIds);
      const candidateCards = entities.cards.filter((card) => {
        const slug = asString(card.data['slug']);
        return (
          preferredIdSet.has(String(card.id)) ||
          (slug !== undefined && preferredIdSet.has(slug)) ||
          (card.data['scenarioId'] !== undefined &&
            sameEntityId(card.data['scenarioId'], scenarioEntityToBuild.id))
        );
      });
      const resolvedPreferredIds = preferredIds.map((id) => {
        const byId = entities.cards.find((card) => String(card.id) === id);
        if (byId) return String(byId.id);
        const bySlug = entities.cards.find((card) => asString(card.data['slug']) === id);
        return bySlug ? String(bySlug.id) : id;
      });
      const orderedCards = orderEntitiesByIds(candidateCards, resolvedPreferredIds);

      for (const card of orderedCards) {
        cards.push(buildCardNode(card, `${ref}/c${cards.length}`));
      }

      // Ссылки на карточки вне поддерева фиксируются как externalReferences.
      // `cardIds` в источнике могут быть slug'ами, поэтому проверяем оба ключа.
      for (const id of preferredIds) {
        if (!cardMap.has(id) && !exportedCardSlugs.has(id)) {
          addExternalReference({
            kind: 'card',
            title: id,
            relation: 'cardUsedByScenario',
            fromRef: ref,
          });
        }
      }
    }

    return buildScenarioNode(scenarioEntityToBuild, ref, cards, source);
  };

  const detachedCards: CardNodeV4[] = [];
  function buildDetachedCard(cardEntity: NormalizedEntity, ref: string): void {
    detachedCards.push(buildCardNode(cardEntity, ref));
  }

  const buildScenarioNode = (
    scenarioEntityToBuild: NormalizedEntity,
    ref: string,
    cards: CardNodeV4[],
    source: EntityData,
  ): ScenarioNodeV4 => {
    const data = scenarioEntityToBuild.data;
    const node: ScenarioNodeV4 = {
      ref,
      title: asString(data['title']) ?? '',
      description: asString(data['description']) ?? '',
      published: asBoolean(data['published']) ?? false,
      cardSource: buildCardSource(source),
      cards,
    };

    const naturalKey = asString(data['naturalKey']);
    if (naturalKey) node.naturalKey = naturalKey;
    const requiredTier = asString(data['requiredTier']);
    if (requiredTier) node.requiredTier = requiredTier as ScenarioNodeV4['requiredTier'];
    const updatedAt = asString(data['updatedAt']);
    if (updatedAt) node.updatedAt = updatedAt;
    const authoringIdea = asString(data['authoringIdea']);
    if (authoringIdea) node.authoringIdea = authoringIdea;
    const ideaUpdatedAt = asString(data['ideaUpdatedAt']);
    if (ideaUpdatedAt) node.ideaUpdatedAt = ideaUpdatedAt;

    idToRef.set(String(scenarioEntityToBuild.id), ref);
    return node;
  };

  // ── Построение урока ─────────────────────────────────────────────────
  const buildLessonNode = (lessonEntityToBuild: NormalizedEntity, ref: string): LessonNodeV4 => {
    const data = lessonEntityToBuild.data;

    let scenarioEntities: NormalizedEntity[];
    if (entityKind === 'scenario' || entityKind === 'card') {
      scenarioEntities = scenarioEntity ? [scenarioEntity] : [];
    } else {
      const preferredIds = asStringArray(data['scenarioIds']);
      const candidateScenarios = entities.scenarios.filter(
        (item) =>
          preferredIds.includes(String(item.id)) ||
          (item.data['lessonId'] !== undefined &&
            sameEntityId(item.data['lessonId'], lessonEntityToBuild.id)),
      );
      scenarioEntities = orderEntitiesByIds(candidateScenarios, preferredIds);
    }

    const scenarios = scenarioEntities.map((item, index) =>
      buildScenarioWithCards(item, `${ref}/s${index}`),
    );

    const node: LessonNodeV4 = {
      ref,
      title: asString(data['title']) ?? '',
      description: asString(data['description']) ?? '',
      scenarios,
      prerequisiteRefs: [],
    };

    const naturalKey = asString(data['naturalKey']);
    if (naturalKey) node.naturalKey = naturalKey;
    const published = asBoolean(data['published']);
    if (published !== undefined) node.published = published;
    const requiredTier = asString(data['requiredTier']);
    if (requiredTier) node.requiredTier = requiredTier as LessonNodeV4['requiredTier'];
    const updatedAt = asString(data['updatedAt']);
    if (updatedAt) node.updatedAt = updatedAt;
    const authoringIdea = asString(data['authoringIdea']);
    if (authoringIdea) node.authoringIdea = authoringIdea;
    const ideaUpdatedAt = asString(data['ideaUpdatedAt']);
    if (ideaUpdatedAt) node.ideaUpdatedAt = ideaUpdatedAt;
    if (data['placeholder'] === true) node.placeholder = true;

    idToRef.set(String(lessonEntityToBuild.id), ref);
    lessonNodeByRawId.set(String(lessonEntityToBuild.id), node);
    return node;
  };

  // ── Построение программы ─────────────────────────────────────────────
  const buildProgramNode = (programEntityToBuild: NormalizedEntity, ref: string): ProgramNodeV4 => {
    const data = programEntityToBuild.data;

    let lessonEntities: NormalizedEntity[];
    if (entityKind === 'lesson' || entityKind === 'scenario' || entityKind === 'card') {
      lessonEntities = lessonEntity ? [lessonEntity] : [];
    } else {
      const preferredIds = asStringArray(data['lessonIds']);
      const candidateLessons = entities.lessons.filter(
        (item) =>
          preferredIds.includes(String(item.id)) ||
          (item.data['programId'] !== undefined &&
            sameEntityId(item.data['programId'], programEntityToBuild.id)),
      );
      lessonEntities = orderEntitiesByIds(candidateLessons, preferredIds);
    }

    const lessons = lessonEntities.map((item, index) => buildLessonNode(item, `${ref}/l${index}`));

    const node: ProgramNodeV4 = {
      ref,
      title: asString(data['title']) ?? '',
      description: asString(data['description']) ?? '',
      lessons,
      prerequisiteRefs: [],
    };

    const naturalKey = asString(data['naturalKey']);
    if (naturalKey) node.naturalKey = naturalKey;
    const published = asBoolean(data['published']);
    if (published !== undefined) node.published = published;
    const requiredTier = asString(data['requiredTier']);
    if (requiredTier) node.requiredTier = requiredTier as ProgramNodeV4['requiredTier'];
    const authoringIdea = asString(data['authoringIdea']);
    if (authoringIdea) node.authoringIdea = authoringIdea;
    const ideaUpdatedAt = asString(data['ideaUpdatedAt']);
    if (ideaUpdatedAt) node.ideaUpdatedAt = ideaUpdatedAt;
    const updatedAt = asString(data['updatedAt']);
    if (updatedAt) node.updatedAt = updatedAt;
    if (data['placeholder'] === true) node.placeholder = true;

    idToRef.set(String(programEntityToBuild.id), ref);
    programNodeByRawId.set(String(programEntityToBuild.id), node);
    return node;
  };

  // ── Включённые программы ─────────────────────────────────────────────
  const courseProgramIds = asStringArray(courseData['programIds']);
  const candidatePrograms = entities.programs.filter(
    (program) =>
      courseProgramIds.includes(String(program.id)) ||
      program.data['courseId'] == null ||
      sameEntityId(program.data['courseId'], courseEntity.id),
  );
  const includedPrograms =
    entityKind === 'course'
      ? orderEntitiesByIds(candidatePrograms, courseProgramIds)
      : programEntity
        ? [programEntity]
        : [];

  const programs = includedPrograms.map((program, index) =>
    buildProgramNode(program, asString(program.data['ref']) ?? `p${index}`),
  );

  // ── Курс ─────────────────────────────────────────────────────────────
  const courseNode: CourseNodeV4 = {
    ref: courseRef,
    title: asString(courseData['title']) ?? rootTitle,
    description: asString(courseData['description']) ?? '',
    languagePair: requireCourseLanguagePair(courseData['languagePair']),
    published: asBoolean(courseData['published']) ?? false,
    programs,
  };

  const courseSlug = asString(courseData['slug']);
  if (courseSlug) courseNode.slug = courseSlug;
  const courseNaturalKey = asString(courseData['naturalKey']);
  if (courseNaturalKey) courseNode.naturalKey = courseNaturalKey;
  const courseOrder = asNumber(courseData['order']);
  if (courseOrder !== undefined) courseNode.order = courseOrder;
  const courseUpdatedAt = asString(courseData['updatedAt']);
  if (courseUpdatedAt) courseNode.updatedAt = courseUpdatedAt;
  if (courseData['authoring'] && typeof courseData['authoring'] === 'object') {
    courseNode.authoring = courseData['authoring'] as CourseNodeV4['authoring'];
  }
  if (courseData['practiceSettings'] && typeof courseData['practiceSettings'] === 'object') {
    courseNode.practiceSettings = courseData[
      'practiceSettings'
    ] as CourseNodeV4['practiceSettings'];
  }

  idToRef.set(String(courseEntity.id), courseRef);

  // ── Проход 2: prerequisites → refs / externalReferences ──────────────
  for (const [rawId, node] of programNodeByRawId) {
    const raw = entities.programs.find((item) => String(item.id) === rawId);
    if (!raw) continue;
    const refs: string[] = [];
    for (const prerequisiteId of asStringArray(raw.data['prerequisiteProgramIds'])) {
      const ref = idToRef.get(String(prerequisiteId));
      if (ref) {
        refs.push(ref);
      } else {
        addExternalReference({
          kind: 'program',
          title: String(prerequisiteId),
          relation: 'prerequisiteProgram',
          fromRef: node.ref!,
        });
      }
    }
    node.prerequisiteRefs = refs;
  }

  for (const [rawId, node] of lessonNodeByRawId) {
    const raw = entities.lessons.find((item) => String(item.id) === rawId);
    if (!raw) continue;
    const refs: string[] = [];
    for (const prerequisiteId of asStringArray(raw.data['prerequisiteLessonIds'])) {
      const ref = idToRef.get(String(prerequisiteId));
      if (ref) {
        refs.push(ref);
      } else {
        addExternalReference({
          kind: 'lesson',
          title: String(prerequisiteId),
          relation: 'prerequisiteLesson',
          fromRef: node.ref!,
        });
      }
    }
    node.prerequisiteRefs = refs;
  }

  // ── Scope / root ─────────────────────────────────────────────────────
  const path: CourseBundleScopePathEntryV4[] = [
    { kind: 'course', ref: courseRef, title: resolveTitle(courseData, undefined, courseEntity.id) },
  ];
  if (programEntity) {
    path.push({
      kind: 'program',
      ref: programRef!,
      title: resolveTitle(programEntity.data, undefined, programEntity.id),
    });
  }
  if (lessonEntity) {
    path.push({
      kind: 'lesson',
      ref: lessonRef!,
      title: resolveTitle(lessonEntity.data, undefined, lessonEntity.id),
    });
  }
  if (scenarioEntity) {
    path.push({
      kind: 'scenario',
      ref: scenarioRef!,
      title: resolveTitle(scenarioEntity.data, undefined, scenarioEntity.id),
    });
  }
  if (entityKind === 'card') {
    path.push({ kind: 'card', ref: rootCardRef!, title: rootTitle });
  }

  const bundleScope: CourseBundleScopeV4 = {
    kind: entityKind,
    ref: rootRef,
    title: rootTitle,
    path,
    ancestors: path.slice(0, -1),
  };
  if (entityKind === 'card') {
    bundleScope.cardAttachment = detached ? 'detached' : 'cardSource';
  }

  const root: CourseBundleRootV4 = {
    kind: entityKind,
    ref: rootRef,
    title: rootTitle,
  };
  if (detached) root.detached = true;

  // ── Статистика ───────────────────────────────────────────────────────
  let lessonCount = 0;
  let scenarioCount = 0;
  let cardCount = detachedCards.length;
  for (const program of programs) {
    lessonCount += program.lessons.length;
    for (const lesson of program.lessons) {
      scenarioCount += lesson.scenarios.length;
      for (const scenario of lesson.scenarios) {
        cardCount += scenario.cards.length;
      }
    }
  }

  const stats: CourseBundleStatsV4 = {
    programs: programs.length,
    lessons: lessonCount,
    scenarios: scenarioCount,
    cards: cardCount,
  };

  const sourceAuthorId = options.sourceAuthorId ?? asString(courseData['authorId']);

  const bundle: CourseBundleV4 = {
    formatVersion: 4,
    exportedAt: new Date().toISOString(),
    scope: bundleScope,
    root,
    course: courseNode,
    stats,
  };

  if (sourceAuthorId) {
    bundle.sourceAuthor = { login: sourceAuthorId };
  }
  if (externalReferences.length > 0) {
    bundle.externalReferences = externalReferences;
  }
  if (detachedCards.length > 0) {
    bundle.detachedCards = detachedCards;
  }

  // Финальная страховка: ни одного ключа, матчащего ^id$|Id$.
  return stripIdFields(bundle);
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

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

/** Извлекает boolean. */
function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

/** Извлекает число. */
function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Извлекает массив строк. */
function asStringArray(value: unknown): string[] {
  return toStringIds(value);
}

/** Возвращает заголовок сущности с fallback на scope/id. */
function resolveTitle(data: EntityData, fallback: string | undefined, id: string): string {
  return asString(data['title']) ?? fallback ?? String(id);
}

/**
 * Приводит `cardSource` к объекту.
 *
 * @remarks
 * Backend может прислать `cardSource` строкой (JSON или просто режимом).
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
      // Не JSON — возможно, backend прислал просто режим.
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

/** Приводит критерии к объекту (поддерживает JSON-строку). */
function normalizeCriteriaSource(value: unknown): EntityData {
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === 'object') {
        return parsed as EntityData;
      }
    } catch {
      return {};
    }
    return {};
  }
  return value && typeof value === 'object' ? (value as EntityData) : {};
}

/** Оставляет только переносимые фильтры критериев. */
function sanitizeCriteria(value: unknown): CardCriteriaV4 {
  const source = normalizeCriteriaSource(value);
  const criteria: Record<string, unknown> = {};
  for (const key of [
    'query',
    'knownLanguage',
    'learningLanguage',
    'difficulty',
    'kinds',
    'tags',
    'published',
  ]) {
    if (source[key] !== undefined) {
      criteria[key] = source[key];
    }
  }
  return criteria as CardCriteriaV4;
}

/** Строит `cardSource` v4 без списка карточек. */
function buildCardSource(source: EntityData): ScenarioCardSourceV4 {
  const mode = source['mode'];

  if (mode === 'criteria') {
    const criteriaSource: Extract<ScenarioCardSourceV4, { mode: 'criteria' }> = {
      mode: 'criteria',
      criteria: sanitizeCriteria(source['criteria']),
      resolvable: false,
    };
    const limit = asNumber(source['limit']);
    if (limit !== undefined) criteriaSource.limit = limit;
    const sort = asString(source['sort']);
    if (sort) criteriaSource.sort = sort as NonNullable<typeof criteriaSource.sort>;
    const seed = asString(source['seed']);
    if (seed) criteriaSource.seed = seed;
    return criteriaSource;
  }

  if (mode === 'snapshot') {
    const snapshotSource: Extract<ScenarioCardSourceV4, { mode: 'snapshot' }> = {
      mode: 'snapshot',
      frozenAt: asString(source['frozenAt']) ?? new Date().toISOString(),
    };
    const criteria = sanitizeCriteria(source['criteria']);
    if (Object.keys(criteria).length > 0) snapshotSource.criteria = criteria;
    const limit = asNumber(source['limit']);
    if (limit !== undefined) snapshotSource.limit = limit;
    return snapshotSource;
  }

  return { mode: 'fixed' };
}

/** Нормализует метаданные карточки без ID-полей. */
function normalizeCardMeta(data: EntityData): CardIndexMetaV4 {
  const source = (data['meta'] as EntityData | undefined) ?? {};
  const lexeme = data['promptLexeme'] as EntityData | undefined;
  const pinyin =
    source['pinyin'] ?? (typeof lexeme?.['pinyin'] === 'string' ? lexeme['pinyin'] : null);
  const tones = source['tones'] ?? (Array.isArray(lexeme?.['tones']) ? lexeme['tones'] : null);

  const meta: Record<string, unknown> = {};
  for (const key of [
    'knownLanguage',
    'learningLanguage',
    'difficulty',
    'tags',
    'published',
    'requiredTier',
    'updatedAt',
  ]) {
    if (source[key] !== undefined) {
      meta[key] = source[key];
    }
  }
  meta['pinyin'] = pinyin ?? null;
  meta['tones'] = tones ?? null;
  return meta as CardIndexMetaV4;
}

/**
 * Извлекает языковую пару курса для v4 (legacy `source`/`target` поддержаны).
 *
 * @remarks
 * В отличие от нормализации карточек, здесь **нельзя** подставлять дефолт
 * `ru/en`: пара курса — обязательное поле v4-контракта, а молчаливая
 * подстановка портит экспорт (C++/Perl/zh превращались в `ru→en`).
 *
 * @throws Если пара не задана, неполная или `known === learning`.
 */
function requireCourseLanguagePair(value: unknown): LanguagePairV4 {
  const source = value && typeof value === 'object' ? (value as EntityData) : {};
  const known = asString(source['known']) ?? asString(source['source']);
  const learning = asString(source['learning']) ?? asString(source['target']);

  if (!known || !learning || known === learning) {
    throw new Error(
      'Не удалось определить языковую пару курса: course.languagePair должен содержать known и learning. ' +
        'Проверьте languagePairId курса.',
    );
  }

  return {
    known: known as ContentLanguage,
    learning: learning as ContentLanguage,
  };
}

/** Рекурсивно удаляет ключи, матчащие `^id$|Id$`. */
function stripIdFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripIdFields(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (ID_FIELD_RE.test(key)) continue;
      result[key] = stripIdFields(child);
    }
    return result as T;
  }
  return value;
}
