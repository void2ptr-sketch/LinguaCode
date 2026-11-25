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
import {
  normalizeCardDifficulty,
  normalizeCardKind,
} from '../../../../entities/card/model/card-enums';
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
import type { ExportEntityKind, ExportScope, ExportWarning } from '../../types';
import { orderEntitiesByIds, sameEntityId, toStringIds } from '../../core/entity-ordering';
import { ExportAncestorMissingError } from '../../core/ancestor-collector';

/** Опции трансформации в v4. */
export type TransformToV4Options = {
  /** Логин автора экспорта (fallback — `course.authorId`). */
  sourceAuthorId?: string;
  /**
   * Коллектор нефатальных предупреждений трансформации.
   *
   * @remarks
   * Экспорт передаёт сюда массив, который затем попадает в `ExportResult.warnings`
   * и показывается в UI. Трансформер не создаёт собственный результат, чтобы
   * сохранить обратную совместимость сигнатуры.
   */
  warnings?: ExportWarning[];
};

/** Kind предка (card не может быть предком). */
type AncestorKind = 'course' | 'program' | 'lesson' | 'scenario';

/** Сырые данные сущности. */
type EntityData = Record<string, unknown>;

/** Коллектор предупреждений. */
type WarnFn = (code: string, message: string) => void;

/**
 * Доменные ID-ключи, которые не должны появляться в v4.
 *
 * @remarks
 * Регулярка применяется только к доменным уровням (course/program/lesson/
 * scenario/card, scope/root, externalReferences), но не рекурсирует в JSONB
 * (`practiceSettings`, `authoring`, `cardSource.criteria`) и kind-specific
 * поля карточки. Иначе пользовательские ключи вроде `defaultLessonId`
 * молча терялись.
 */
const DOMAIN_ID_FIELD_RE = /^id$|Id$|Ids$/;

/** Структурные фильтры criteria, которые нельзя перенести в v4. */
const CRITERIA_STRUCTURAL_KEYS = [
  'courseId',
  'programId',
  'lessonId',
  'scenarioId',
  'page',
] as const;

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

  const warnings = options.warnings ?? [];
  const warn: WarnFn = (code, message) => {
    warnings.push({ code, message });
  };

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

  // Автор курса вычисляем до обхода дерева: он нужен и для course.author,
  // и для диагностики наследования авторства узлов ниже курса.
  const authorResolution = resolveAuthorLogin(courseData, options.sourceAuthorId);
  const courseAuthorLogin = authorResolution.login;
  if (authorResolution.fallbackFromAuthorId) {
    warn(
      'AUTHOR_LOGIN_FALLBACK',
      `Логин автора курса собран из числового authorId «${courseAuthorLogin ?? ''}».`,
    );
  }

  const warnNodeAuthorInherited = (
    kindLabel: string,
    data: EntityData,
    ref: string,
    title: string,
  ): void => {
    const nodeAuthor = resolveNodeAuthor(data);
    if (!nodeAuthor) return;
    if (courseAuthorLogin && nodeAuthor === courseAuthorLogin) return;
    const replacement = courseAuthorLogin
      ? `автором курса «${courseAuthorLogin}»`
      : 'автором курса (в файле не задан)';
    warn(
      'NODE_AUTHOR_INHERITED',
      `Автор ${kindLabel} «${title}» (${ref}) «${nodeAuthor}» заменён ${replacement}.`,
    );
  };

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
    // Дедупликация по natural key: один и тот же внешний узел может
    // упоминаться несколькими fromRef. `title` — fallback, если slug неизвестен.
    const key = `${ref.relation}:${ref.kind}:${ref.slug ?? ref.title}`;
    if (externalKeys.has(key)) return;
    externalKeys.add(key);
    externalReferences.push(ref);
  };

  // ── Построение карточки ──────────────────────────────────────────────
  const buildCardNode = (cardEntity: NormalizedEntity, ref: string): CardNodeV4 => {
    const data = cardEntity.data;
    const metaSource = (data['meta'] as EntityData | undefined) ?? {};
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
      // Сырые backend/доменные DTO не должны протекать в v4.
      'content',
      'dataJson',
      'card_order',
      // Канонические поля собираются ниже из data/meta.
      'kind',
      'published',
      'requiredTier',
      'difficulty',
      'tags',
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

    // `kind`/`difficulty` канонизируются уже в v4: SELECT → select,
    // BEGINNER → beginner. Неизвестный kind безопасно падает в `select`.
    node['kind'] = normalizeCardKind(data['kind']) ?? 'select';
    node['title'] = asString(data['title']) ?? '';
    const appearance = data['appearance'];
    node['appearance'] =
      appearance && typeof appearance === 'object'
        ? appearance
        : { theme: 'azure-blue', fontSize: 'md' };
    node['meta'] = normalizeCardMeta(data);

    // Один источник истины: каталоговые поля живут top-level, `meta` —
    // только каталожные/фонетические поля. Legacy `meta.*` читаем как fallback.
    const published = asBoolean(data['published']) ?? asBoolean(metaSource['published']);
    if (published !== undefined) node['published'] = published;
    const requiredTier = asString(data['requiredTier']) ?? asString(metaSource['requiredTier']);
    if (requiredTier) node['requiredTier'] = requiredTier;
    const difficulty = normalizeCardDifficulty(data['difficulty'] ?? metaSource['difficulty']);
    if (difficulty) node['difficulty'] = difficulty;
    const tags = asStringArray(data['tags'] ?? metaSource['tags']);
    if (tags.length > 0) node['tags'] = tags;

    if (data['placeholder'] === true) node['placeholder'] = true;

    warnNodeAuthorInherited('карточки', data, ref, asString(data['title']) ?? '');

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
          const externalSlug = findNaturalKeyById(entities.cards, id);
          addExternalReference({
            kind: 'card',
            ...(externalSlug ? { slug: externalSlug } : {}),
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
      cardSource: buildCardSource(source, ref, warn),
      cards,
    };

    const naturalKey = asString(data['naturalKey']);
    if (naturalKey) node.naturalKey = naturalKey;
    const slug = asString(data['slug']) ?? naturalKey;
    if (slug) node.slug = slug;
    const requiredTier = asString(data['requiredTier']);
    if (requiredTier) node.requiredTier = requiredTier as ScenarioNodeV4['requiredTier'];
    const visibility = asString(data['visibility']);
    if (visibility) node.visibility = visibility as ScenarioNodeV4['visibility'];
    const order = asNumber(data['order']);
    if (order !== undefined) node.order = order;
    const createdAt = asString(data['createdAt']);
    if (createdAt) node.createdAt = createdAt;
    const updatedAt = asString(data['updatedAt']);
    if (updatedAt) node.updatedAt = updatedAt;
    const authoringIdea = asString(data['authoringIdea']);
    if (authoringIdea) node.authoringIdea = authoringIdea;
    const ideaUpdatedAt = asString(data['ideaUpdatedAt']);
    if (ideaUpdatedAt) node.ideaUpdatedAt = ideaUpdatedAt;

    warnNodeAuthorInherited('сценария', data, ref, node.title);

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
    const slug = asString(data['slug']) ?? naturalKey;
    if (slug) node.slug = slug;
    const published = asBoolean(data['published']);
    if (published !== undefined) node.published = published;
    const requiredTier = asString(data['requiredTier']);
    if (requiredTier) node.requiredTier = requiredTier as LessonNodeV4['requiredTier'];
    const visibility = asString(data['visibility']);
    if (visibility) node.visibility = visibility as LessonNodeV4['visibility'];
    const order = asNumber(data['order']);
    if (order !== undefined) node.order = order;
    const createdAt = asString(data['createdAt']);
    if (createdAt) node.createdAt = createdAt;
    const updatedAt = asString(data['updatedAt']);
    if (updatedAt) node.updatedAt = updatedAt;
    const authoringIdea = asString(data['authoringIdea']);
    if (authoringIdea) node.authoringIdea = authoringIdea;
    const ideaUpdatedAt = asString(data['ideaUpdatedAt']);
    if (ideaUpdatedAt) node.ideaUpdatedAt = ideaUpdatedAt;
    if (data['placeholder'] === true) node.placeholder = true;

    warnNodeAuthorInherited('урока', data, ref, node.title);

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
    const slug = asString(data['slug']) ?? naturalKey;
    if (slug) node.slug = slug;
    const published = asBoolean(data['published']);
    if (published !== undefined) node.published = published;
    const requiredTier = asString(data['requiredTier']);
    if (requiredTier) node.requiredTier = requiredTier as ProgramNodeV4['requiredTier'];
    const visibility = asString(data['visibility']);
    if (visibility) node.visibility = visibility as ProgramNodeV4['visibility'];
    const order = asNumber(data['order']);
    if (order !== undefined) node.order = order;
    const authoringIdea = asString(data['authoringIdea']);
    if (authoringIdea) node.authoringIdea = authoringIdea;
    const ideaUpdatedAt = asString(data['ideaUpdatedAt']);
    if (ideaUpdatedAt) node.ideaUpdatedAt = ideaUpdatedAt;
    const createdAt = asString(data['createdAt']);
    if (createdAt) node.createdAt = createdAt;
    const updatedAt = asString(data['updatedAt']);
    if (updatedAt) node.updatedAt = updatedAt;
    if (data['placeholder'] === true) node.placeholder = true;

    warnNodeAuthorInherited('программы', data, ref, node.title);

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
  // `programs` добавляем в конце, чтобы метаданные курса (slug, author,
  // authoringIdea, practiceSettings) были видны в начале объекта, а не
  // после многотысячного массива программ.
  const courseNode = {
    ref: courseRef,
    title: asString(courseData['title']) ?? rootTitle,
    description: asString(courseData['description']) ?? '',
    languagePair: requireCourseLanguagePair(courseData['languagePair']),
    published: asBoolean(courseData['published']) ?? false,
  } as CourseNodeV4;

  const courseSlug = asString(courseData['slug']);
  if (courseSlug) courseNode.slug = courseSlug;
  const courseNaturalKey = asString(courseData['naturalKey']);
  if (courseNaturalKey) courseNode.naturalKey = courseNaturalKey;
  const courseRequiredTier = asString(courseData['requiredTier']);
  if (courseRequiredTier) {
    courseNode.requiredTier = courseRequiredTier as CourseNodeV4['requiredTier'];
  }
  const courseVisibility = asString(courseData['visibility']);
  if (courseVisibility) {
    courseNode.visibility = courseVisibility as CourseNodeV4['visibility'];
  }
  const courseOrder = asNumber(courseData['order']);
  if (courseOrder !== undefined) courseNode.order = courseOrder;
  const courseCreatedAt = asString(courseData['createdAt']);
  if (courseCreatedAt) courseNode.createdAt = courseCreatedAt;
  const courseUpdatedAt = asString(courseData['updatedAt']);
  if (courseUpdatedAt) courseNode.updatedAt = courseUpdatedAt;
  if (courseAuthorLogin) courseNode.author = { login: courseAuthorLogin };
  const courseAuthoring =
    courseData['authoring'] && typeof courseData['authoring'] === 'object'
      ? (courseData['authoring'] as EntityData)
      : undefined;
  // Flat `authoringIdea` приходит из `CourseExportResponse`; nested
  // `authoring.idea` — fallback для overlay/seed/legacy-курсов.
  const courseAuthoringIdea =
    asString(courseData['authoringIdea']) ?? asString(courseAuthoring?.['idea']);
  if (courseAuthoringIdea) courseNode.authoringIdea = courseAuthoringIdea;
  const courseIdeaUpdatedAt =
    asString(courseData['ideaUpdatedAt']) ?? asString(courseAuthoring?.['ideaUpdatedAt']);
  if (courseIdeaUpdatedAt) courseNode.ideaUpdatedAt = courseIdeaUpdatedAt;
  if (courseAuthoring) {
    courseNode.authoring = courseAuthoring as CourseNodeV4['authoring'];
  }
  const coursePracticeSettings = normalizePracticeSettings(courseData['practiceSettings']);
  if (coursePracticeSettings) {
    courseNode.practiceSettings = coursePracticeSettings as CourseNodeV4['practiceSettings'];
  }
  courseNode.programs = programs;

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
        const externalSlug = findNaturalKeyById(entities.programs, prerequisiteId);
        addExternalReference({
          kind: 'program',
          ...(externalSlug ? { slug: externalSlug } : {}),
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
        const externalSlug = findNaturalKeyById(entities.lessons, prerequisiteId);
        addExternalReference({
          kind: 'lesson',
          ...(externalSlug ? { slug: externalSlug } : {}),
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

  const sourceAuthorId = courseAuthorLogin;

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

/**
 * Ищет natural key (`slug` → `naturalKey`) сущности по ID или slug.
 *
 * @remarks
 * Нужен для `externalReferences`: если внешняя сущность всё же загружена,
 * её `slug`/`naturalKey` переносится в файл, чтобы импорт мог связать узел.
 */
function findNaturalKeyById(entities: readonly NormalizedEntity[], id: string): string | undefined {
  const found = entities.find(
    (entity) => sameEntityId(entity.id, id) || asString(entity.data['slug']) === String(id),
  );
  if (!found) return undefined;
  return asString(found.data['slug']) ?? asString(found.data['naturalKey']);
}

/** Результат разрешения автора курса. */
type AuthorResolution = {
  login?: string;
  /** true, если логин пришлось собрать из числового `course.authorId`. */
  fallbackFromAuthorId: boolean;
};

/**
 * Определяет логин автора курса.
 *
 * @remarks
 * Приоритет: `course.author.login` → `options.sourceAuthorId` → `course.authorId`.
 * Fallback из `authorId` помечается отдельно: это потеря исходного логина,
 * о которой экспорт сообщает предупреждением `AUTHOR_LOGIN_FALLBACK`.
 */
function resolveAuthorLogin(courseData: EntityData, fallback?: string): AuthorResolution {
  const author = courseData['author'];
  const authorLogin =
    author && typeof author === 'object' ? asString((author as EntityData)['login']) : undefined;
  if (authorLogin) {
    return { login: authorLogin, fallbackFromAuthorId: false };
  }

  const fallbackLogin = asString(fallback);
  if (fallbackLogin) {
    return { login: fallbackLogin, fallbackFromAuthorId: false };
  }

  const authorId = asString(courseData['authorId']);
  return { login: authorId, fallbackFromAuthorId: authorId !== undefined };
}

/** Извлекает автора узла (`author.login` или `authorId`). */
function resolveNodeAuthor(data: EntityData): string | undefined {
  const author = data['author'];
  const login =
    author && typeof author === 'object' ? asString((author as EntityData)['login']) : undefined;
  return login ?? asString(data['authorId']);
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
 * Приводит `practiceSettings` к объекту.
 *
 * @remarks
 * `CourseExportResponse` отдаёт JSONB-строку; `getBundle` обычно парсит её
 * заранее, но exporter не должен терять настройки, если пришёл сырой DTO.
 */
function normalizePracticeSettings(value: unknown): EntityData | undefined {
  if (value && typeof value === 'object') {
    return value as EntityData;
  }
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? (parsed as EntityData) : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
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

/** Результат санитизации критериев. */
type SanitizedCriteria = {
  criteria: CardCriteriaV4;
  /** Структурные фильтры, которые нельзя перенести в v4. */
  droppedStructuralKeys: string[];
};

/**
 * Оставляет только переносимые фильтры критериев.
 *
 * @remarks
 * `courseId`/`programId`/`lessonId`/`scenarioId`/`page` — структурные
 * фильтры целевой БД. В v4 они не переносятся; вызывающий код обязан
 * сообщить об этом через `CRITERIA_STRUCTURAL_FILTERS_DROPPED`.
 */
function sanitizeCriteria(value: unknown): SanitizedCriteria {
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

  const droppedStructuralKeys = CRITERIA_STRUCTURAL_KEYS.filter((key) => source[key] !== undefined);
  return { criteria: criteria as CardCriteriaV4, droppedStructuralKeys };
}

/** Строит `cardSource` v4 без списка карточек. */
function buildCardSource(source: EntityData, ref: string, warn: WarnFn): ScenarioCardSourceV4 {
  const mode = source['mode'];

  if (mode === 'criteria') {
    const sanitized = sanitizeCriteria(source['criteria']);
    warnCriteriaFiltersDropped(sanitized, ref, warn);
    const criteriaSource: Extract<ScenarioCardSourceV4, { mode: 'criteria' }> = {
      mode: 'criteria',
      criteria: sanitized.criteria,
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
    const sanitized = sanitizeCriteria(source['criteria']);
    warnCriteriaFiltersDropped(sanitized, ref, warn);
    if (Object.keys(sanitized.criteria).length > 0) {
      snapshotSource.criteria = sanitized.criteria;
    }
    const limit = asNumber(source['limit']);
    if (limit !== undefined) snapshotSource.limit = limit;
    return snapshotSource;
  }

  return { mode: 'fixed' };
}

/** Сообщает о вырезанных структурных фильтрах criteria. */
function warnCriteriaFiltersDropped(sanitized: SanitizedCriteria, ref: string, warn: WarnFn): void {
  if (sanitized.droppedStructuralKeys.length === 0) return;
  warn(
    'CRITERIA_STRUCTURAL_FILTERS_DROPPED',
    `Из criteria сценария ${ref} вырезаны структурные фильтры: ${sanitized.droppedStructuralKeys.join(', ')}.`,
  );
}

/**
 * Нормализует `meta` карточки.
 *
 * @remarks
 * Единственный источник истины для каталоговых полей — top-level
 * (`published`, `requiredTier`, `difficulty`, `tags`). В `meta` остаются
 * только каталожно-фонетические поля: `knownLanguage`, `learningLanguage`,
 * `pinyin`, `tones`, `updatedAt`. Legacy-значения `meta.difficulty` и др.
 * читаются как fallback при сборке top-level, но в v4 не дублируются.
 */
function normalizeCardMeta(data: EntityData): CardIndexMetaV4 {
  const source = (data['meta'] as EntityData | undefined) ?? {};
  const lexeme = data['promptLexeme'] as EntityData | undefined;
  const pinyin =
    source['pinyin'] ?? (typeof lexeme?.['pinyin'] === 'string' ? lexeme['pinyin'] : null);
  const tones = source['tones'] ?? (Array.isArray(lexeme?.['tones']) ? lexeme['tones'] : null);

  const meta: Record<string, unknown> = {};
  for (const key of ['knownLanguage', 'learningLanguage', 'updatedAt']) {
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

/**
 * Финальная страховка: удаляет доменные ID-ключи из v4.
 *
 * @remarks
 * Обходятся только доменные уровни (`course`, `program`, `lesson`,
 * `scenario`, `card`, `scope`, `root`, `externalReferences`). Вложенные
 * JSONB-поля (`practiceSettings`, `authoring`, `cardSource.criteria`),
 * `meta` и kind-specific поля карточки не затрагиваются: там пользовательские
 * ключи вроде `defaultLessonId` или `activeCourseId` — легитимные данные.
 */
function stripIdFields(bundle: CourseBundleV4): CourseBundleV4 {
  stripShallowDomainIds(bundle.course as unknown as Record<string, unknown>);
  for (const program of bundle.course.programs) {
    stripShallowDomainIds(program as unknown as Record<string, unknown>);
    for (const lesson of program.lessons) {
      stripShallowDomainIds(lesson as unknown as Record<string, unknown>);
      for (const scenario of lesson.scenarios) {
        stripShallowDomainIds(scenario as unknown as Record<string, unknown>);
        for (const card of scenario.cards) {
          stripShallowDomainIds(card as unknown as Record<string, unknown>);
        }
      }
    }
  }

  for (const card of bundle.detachedCards ?? []) {
    stripShallowDomainIds(card as unknown as Record<string, unknown>);
  }

  stripShallowDomainIds(bundle.scope as unknown as Record<string, unknown>);
  for (const entry of bundle.scope.path) {
    stripShallowDomainIds(entry as unknown as Record<string, unknown>);
  }
  for (const entry of bundle.scope.ancestors) {
    stripShallowDomainIds(entry as unknown as Record<string, unknown>);
  }
  stripShallowDomainIds(bundle.root as unknown as Record<string, unknown>);

  for (const external of bundle.externalReferences ?? []) {
    stripShallowDomainIds(external as unknown as Record<string, unknown>);
  }
  if (bundle.stats) {
    stripShallowDomainIds(bundle.stats as unknown as Record<string, unknown>);
  }
  if (bundle.sourceAuthor) {
    stripShallowDomainIds(bundle.sourceAuthor as unknown as Record<string, unknown>);
  }

  return bundle;
}

/** Удаляет ID-подобные ключи только из текущего объекта. */
function stripShallowDomainIds(record: Record<string, unknown>): void {
  for (const key of Object.keys(record)) {
    if (DOMAIN_ID_FIELD_RE.test(key)) {
      delete record[key];
    }
  }
}
