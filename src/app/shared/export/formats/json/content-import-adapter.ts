/**
 * Adapter: CourseBundle v4 (nested, ID-less) → flat `ContentImportRequest`.
 *
 * @remarks
 * Backend `POST /api/v1/content/import` принимает не вложенное дерево v4,
 * а плоский набор узлов с file-local `key`/`parentKey`. Этот модуль:
 *
 * 1. вычисляет `ref` по тем же правилам, что и экспорт v4;
 * 2. оставляет только поддерево выбранного root (для attach-импорта);
 * 3. разворачивает его в `courses/programs/lessons/scenarios/cards`;
 * 4. собирает `target` (родитель выбранного узла) и `root`;
 * 5. переносит kind-specific поля карточки в `dataJson`.
 *
 * Предки из файла не импортируются: для `program/lesson/scenario/card`
 * привязка идёт к `target`, который передаёт Проводник контента.
 */

import type {
  CardImportNodeDto,
  ContentImportRequest,
  ContentImportTargetDto,
  CourseImportNodeDto,
  JsonNode,
  LessonImportNodeDto,
  ProgramImportNodeDto,
  ScenarioImportNodeDto,
} from '../../../api/generated/models';
import type {
  CardNodeV4,
  CardIndexMetaV4,
  CourseBundleV4,
  CourseNodeV4,
  LessonNodeV4,
  ProgramNodeV4,
  ScenarioNodeV4,
} from '../../../../entities/course/utils/course-bundle.types';
import {
  normalizeCardDifficulty,
  normalizeCardKind,
} from '../../../../entities/card/model/card-enums';
import type { ImportMode, ImportTarget, ImportWarning } from '../../types';

/** Политика по умолчанию для criteria-сценариев с импортируемыми карточками. */
export const DEFAULT_CRITERIA_POLICY = 'fixed';

/** Опции сборки запроса импорта. */
export type ContentImportAdapterOptions = {
  /** Целевой узел attach-импорта; `null`/`undefined` — создание нового курса. */
  target?: ImportTarget | null;
  /** Валидация и план без записи. */
  dryRun?: boolean;
  /** Числовой ID языковой пары, разрешённый из `course.languagePair`. */
  languagePairId?: number;
  /** Политика criteria-сценариев с импортируемыми карточками. */
  criteriaPolicy?: string;
};

/** Результат сборки запроса. */
export type ContentImportBuildResult = {
  /** Готовое тело для `POST /api/v1/content/import`. */
  request: ContentImportRequest;
  /** Режим импорта. */
  mode: ImportMode;
  /** Целевой узел (нет для создания курса). */
  target?: ImportTarget;
  /** Локальные предупреждения адаптера. */
  warnings: ImportWarning[];
};

/** Проиндексированный узел v4. */
type IndexedNode<T> = {
  node: T;
  ref: string;
  parentRef?: string;
  index: number;
};

/** Плоский индекс v4-дерева. */
type IndexedBundle = {
  courseRef: string;
  course: CourseNodeV4;
  programs: IndexedNode<ProgramNodeV4>[];
  lessons: IndexedNode<LessonNodeV4>[];
  scenarios: IndexedNode<ScenarioNodeV4>[];
  cards: IndexedNode<CardNodeV4>[];
  detachedCards: IndexedNode<CardNodeV4>[];
};

/** Поддерево, выбранное для импорта. */
type SelectedSubtree = {
  course: CourseNodeV4 | null;
  programs: IndexedNode<ProgramNodeV4>[];
  lessons: IndexedNode<LessonNodeV4>[];
  scenarios: IndexedNode<ScenarioNodeV4>[];
  cards: IndexedNode<CardNodeV4>[];
  detachedCards: IndexedNode<CardNodeV4>[];
  rootRef: string;
};

/**
 * Собирает `ContentImportRequest` из v4-пакета.
 *
 * @param bundle — валидный CourseBundle v4.
 * @param options — target, dryRun, languagePairId, criteriaPolicy.
 * @returns Запрос, режим, target и предупреждения.
 * @throws Error с кодом `IMPORT_ROOT_NOT_FOUND`, если root отсутствует в дереве.
 */
export function buildContentImportRequest(
  bundle: CourseBundleV4,
  options: ContentImportAdapterOptions = {},
): ContentImportBuildResult {
  const indexed = indexBundle(bundle);
  const subtree = selectSubtree(indexed, bundle.root.kind, bundle.root.ref);
  const target = normalizeTarget(options.target);
  const mode: ImportMode = target ? 'attach' : 'create-new-course';
  const warnings: ImportWarning[] = [];

  if (bundle.externalReferences && bundle.externalReferences.length > 0) {
    warnings.push({
      code: 'EXTERNAL_REFERENCES_IGNORED',
      message: `Внешние ссылки (${bundle.externalReferences.length}) не импортируются.`,
    });
  }

  if (bundle.root.detached) {
    warnings.push({
      code: 'DETACHED_ROOT',
      message: 'Карточка экспортирована отдельно от criteria-сценария; импорт будет пропущен.',
    });
  }

  // Backend import-DTO не принимает prerequisiteRefs: связи между узлами
  // восстанавливаются только по вложенности. Не теряем это молча.
  const prerequisiteRefsCount =
    subtree.programs.reduce((sum, entry) => sum + (entry.node.prerequisiteRefs?.length ?? 0), 0) +
    subtree.lessons.reduce((sum, entry) => sum + (entry.node.prerequisiteRefs?.length ?? 0), 0);
  if (prerequisiteRefsCount > 0) {
    warnings.push({
      code: 'PREREQUISITE_REFS_DROPPED',
      message: `Связи prerequisiteRefs (${prerequisiteRefsCount}) не поддерживаются backend-импортом и будут отброшены.`,
    });
  }

  const hasCriteriaWithCards = subtree.scenarios.some(
    (entry) => entry.node.cardSource.mode === 'criteria' && entry.node.cards.length > 0,
  );
  if (hasCriteriaWithCards) {
    warnings.push({
      code: 'CRITERIA_POLICY_APPLIED',
      message: `Criteria-сценарий содержит карточки: применяется политика «${options.criteriaPolicy ?? DEFAULT_CRITERIA_POLICY}».`,
    });
  }

  const languagePairId = options.languagePairId;
  const scenarioCardRefs = buildScenarioCardRefs(subtree);
  const criteriaPolicy = hasCriteriaWithCards
    ? (options.criteriaPolicy ?? DEFAULT_CRITERIA_POLICY)
    : undefined;

  const authorLogin = bundle.sourceAuthor?.login ?? bundle.course.author?.login;
  const request: ContentImportRequest = {
    formatVersion: 4,
    dryRun: options.dryRun ?? false,
    root: {
      type: bundle.root.kind.toUpperCase(),
      key: subtree.rootRef,
      detached: bundle.root.detached ?? false,
    },
    ...(authorLogin ? { author: { login: authorLogin } } : {}),
    ...(subtree.course
      ? { courses: [mapCourse(subtree.course, languagePairId)] }
      : { courses: [] }),
    programs: subtree.programs.map((entry) => mapProgram(entry, languagePairId)),
    lessons: subtree.lessons.map((entry) => mapLesson(entry, languagePairId)),
    scenarios: subtree.scenarios.map((entry) =>
      mapScenario(entry, scenarioCardRefs, languagePairId, criteriaPolicy),
    ),
    cards: subtree.cards.map((entry) => mapCard(entry, languagePairId)),
    ...(subtree.detachedCards.length > 0
      ? {
          detachedCards: subtree.detachedCards.map(
            (entry) => mapCard(entry, languagePairId) as JsonNode,
          ),
        }
      : {}),
    ...(target ? { target: toTargetDto(target), mode: 'attach' as const } : {}),
    ...(criteriaPolicy ? { criteriaPolicy } : {}),
  };

  return { request, mode, target, warnings };
}

/** Строит плоский индекс v4-дерева с вычисленными `ref`. */
function indexBundle(bundle: CourseBundleV4): IndexedBundle {
  const courseRef = bundle.course.ref ?? 'c0';
  const programs: IndexedNode<ProgramNodeV4>[] = [];
  const lessons: IndexedNode<LessonNodeV4>[] = [];
  const scenarios: IndexedNode<ScenarioNodeV4>[] = [];
  const cards: IndexedNode<CardNodeV4>[] = [];

  bundle.course.programs.forEach((program, programIndex) => {
    const programRef = program.ref ?? `p${programIndex}`;
    programs.push({ node: program, ref: programRef, parentRef: courseRef, index: programIndex });

    program.lessons.forEach((lesson, lessonIndex) => {
      const lessonRef = lesson.ref ?? `${programRef}/l${lessonIndex}`;
      lessons.push({ node: lesson, ref: lessonRef, parentRef: programRef, index: lessonIndex });

      lesson.scenarios.forEach((scenario, scenarioIndex) => {
        const scenarioRef = scenario.ref ?? `${lessonRef}/s${scenarioIndex}`;
        scenarios.push({
          node: scenario,
          ref: scenarioRef,
          parentRef: lessonRef,
          index: scenarioIndex,
        });

        scenario.cards.forEach((card, cardIndex) => {
          const cardRef = card.ref ?? `${scenarioRef}/c${cardIndex}`;
          cards.push({ node: card, ref: cardRef, parentRef: scenarioRef, index: cardIndex });
        });
      });
    });
  });

  const detachedParentRef =
    [...bundle.scope.path].reverse().find((entry) => entry.kind === 'scenario')?.ref ??
    bundle.scope.ref;
  const detachedCards: IndexedNode<CardNodeV4>[] = (bundle.detachedCards ?? []).map(
    (card, index) => ({
      node: card,
      ref: card.ref ?? `${detachedParentRef}/d${index}`,
      parentRef: undefined,
      index,
    }),
  );

  return {
    courseRef,
    course: bundle.course,
    programs,
    lessons,
    scenarios,
    cards,
    detachedCards,
  };
}

/** Оставляет только поддерево выбранного root. */
function selectSubtree(
  indexed: IndexedBundle,
  rootKind: CourseBundleV4['root']['kind'],
  rootRef: string,
): SelectedSubtree {
  if (rootKind === 'course') {
    return {
      course: indexed.course,
      programs: indexed.programs,
      lessons: indexed.lessons,
      scenarios: indexed.scenarios,
      cards: indexed.cards,
      detachedCards: indexed.detachedCards,
      rootRef: indexed.courseRef,
    };
  }

  if (rootKind === 'program') {
    const program = indexed.programs.find((entry) => entry.ref === rootRef);
    if (!program) throw new Error('IMPORT_ROOT_NOT_FOUND');
    const lessons = indexed.lessons.filter((entry) => entry.parentRef === rootRef);
    const lessonRefs = new Set(lessons.map((entry) => entry.ref));
    const scenarios = indexed.scenarios.filter(
      (entry) => entry.parentRef !== undefined && lessonRefs.has(entry.parentRef),
    );
    const scenarioRefs = new Set(scenarios.map((entry) => entry.ref));
    const cards = indexed.cards.filter(
      (entry) => entry.parentRef !== undefined && scenarioRefs.has(entry.parentRef),
    );
    return {
      course: null,
      programs: [{ ...program, parentRef: undefined }],
      lessons,
      scenarios,
      cards,
      detachedCards: [],
      rootRef,
    };
  }

  if (rootKind === 'lesson') {
    const lesson = indexed.lessons.find((entry) => entry.ref === rootRef);
    if (!lesson) throw new Error('IMPORT_ROOT_NOT_FOUND');
    const scenarios = indexed.scenarios.filter((entry) => entry.parentRef === rootRef);
    const scenarioRefs = new Set(scenarios.map((entry) => entry.ref));
    const cards = indexed.cards.filter(
      (entry) => entry.parentRef !== undefined && scenarioRefs.has(entry.parentRef),
    );
    return {
      course: null,
      programs: [],
      lessons: [{ ...lesson, parentRef: undefined }],
      scenarios,
      cards,
      detachedCards: [],
      rootRef,
    };
  }

  if (rootKind === 'scenario') {
    const scenario = indexed.scenarios.find((entry) => entry.ref === rootRef);
    if (!scenario) throw new Error('IMPORT_ROOT_NOT_FOUND');
    const cards = indexed.cards.filter((entry) => entry.parentRef === rootRef);
    return {
      course: null,
      programs: [],
      lessons: [],
      scenarios: [{ ...scenario, parentRef: undefined }],
      cards,
      detachedCards: [],
      rootRef,
    };
  }

  const card = indexed.cards.find((entry) => entry.ref === rootRef);
  if (card) {
    return {
      course: null,
      programs: [],
      lessons: [],
      scenarios: [],
      cards: [{ ...card, parentRef: undefined }],
      detachedCards: [],
      rootRef,
    };
  }

  const detached = indexed.detachedCards.find((entry) => entry.ref === rootRef);
  if (!detached) throw new Error('IMPORT_ROOT_NOT_FOUND');
  return {
    course: null,
    programs: [],
    lessons: [],
    scenarios: [],
    cards: [],
    detachedCards: [detached],
    rootRef,
  };
}

/** Возвращает `ref` карточек для каждого сценария. */
function buildScenarioCardRefs(
  subtree: SelectedSubtree,
): Map<IndexedNode<ScenarioNodeV4>, string[]> {
  const result = new Map<IndexedNode<ScenarioNodeV4>, string[]>();
  for (const scenario of subtree.scenarios) {
    const refs = subtree.cards
      .filter((card) => card.parentRef === scenario.ref)
      .map((card) => card.ref);
    result.set(scenario, refs);
  }
  return result;
}

/** Нормализует target: `course` означает создание нового курса. */
function normalizeTarget(target: ImportTarget | null | undefined): ImportTarget | undefined {
  if (!target || target.kind === 'course') {
    return undefined;
  }
  return target;
}

/** Преобразует target в DTO backend. */
function toTargetDto(target: ImportTarget): ContentImportTargetDto {
  switch (target.kind) {
    case 'program':
      return { type: 'COURSE', id: toApiId(target.courseId) };
    case 'lesson':
      return { type: 'PROGRAM', id: toApiId(target.programId) };
    case 'scenario':
      return { type: 'LESSON', id: toApiId(target.lessonId) };
    case 'card':
      // CARD не может быть target: карточка прикрепляется к родительскому сценарию.
      return { type: 'SCENARIO', id: toApiId(target.scenarioId) };
    default:
      return {};
  }
}

/**
 * Приводит ID к числу.
 *
 * @remarks
 * В production ID числовые. В mock/dev встречаются slug-ID; сохраняем строку,
 * чтобы mock-интерсептор мог её использовать. Реальный backend такие ID отклонит.
 */
function toApiId(id: string | undefined): number | undefined {
  if (!id) return undefined;
  const numeric = Number(id);
  return Number.isFinite(numeric) ? numeric : (id as unknown as number);
}

/** Маппит курс. */
function mapCourse(course: CourseNodeV4, languagePairId?: number): CourseImportNodeDto {
  const practiceSettings = serializePracticeSettings(course.practiceSettings);
  return {
    key: course.ref ?? 'c0',
    title: course.title,
    slug: course.slug ?? course.naturalKey,
    order: course.order ?? 0,
    requiredTier: course.requiredTier,
    published: course.published,
    visibility: course.visibility,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    languagePairId,
    // Коды пары передаём рядом с ID: бэкенд может сверить их с
    // `languagePairId` и вернуть `LANGUAGE_PAIR_MISMATCH` при расхождении.
    languagePair: course.languagePair
      ? { known: course.languagePair.known, learning: course.languagePair.learning }
      : undefined,
    description: course.description,
    ...(practiceSettings !== undefined ? { practiceSettings } : {}),
    authoringIdea: course.authoringIdea ?? course.authoring?.idea,
    ideaUpdatedAt: course.ideaUpdatedAt ?? course.authoring?.ideaUpdatedAt,
  };
}

/** Маппит программу. */
function mapProgram(
  entry: IndexedNode<ProgramNodeV4>,
  languagePairId?: number,
): ProgramImportNodeDto {
  const node = entry.node;
  return {
    key: entry.ref,
    parentKey: entry.parentRef,
    title: node.title,
    slug: node.slug ?? node.naturalKey,
    order: node.order ?? entry.index,
    requiredTier: node.requiredTier,
    published: node.published,
    visibility: node.visibility,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    languagePairId,
    description: node.description,
    authoringIdea: node.authoringIdea,
    ideaUpdatedAt: node.ideaUpdatedAt,
  };
}

/** Маппит урок. */
function mapLesson(entry: IndexedNode<LessonNodeV4>, languagePairId?: number): LessonImportNodeDto {
  const node = entry.node;
  return {
    key: entry.ref,
    parentKey: entry.parentRef,
    title: node.title,
    slug: node.slug ?? node.naturalKey,
    order: node.order ?? entry.index,
    requiredTier: node.requiredTier,
    published: node.published,
    visibility: node.visibility,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    languagePairId,
    description: node.description,
    authoringIdea: node.authoringIdea,
    ideaUpdatedAt: node.ideaUpdatedAt,
  };
}

/** Маппит сценарий. */
function mapScenario(
  entry: IndexedNode<ScenarioNodeV4>,
  cardRefs: Map<IndexedNode<ScenarioNodeV4>, string[]>,
  languagePairId: number | undefined,
  criteriaPolicy: string | undefined,
): ScenarioImportNodeDto {
  const node = entry.node;
  const refs = cardRefs.get(entry) ?? [];
  const isCriteria = node.cardSource.mode === 'criteria';
  const includeCards = !isCriteria || (refs.length > 0 && criteriaPolicy === 'fixed');

  return {
    key: entry.ref,
    parentKey: entry.parentRef,
    title: node.title,
    slug: node.slug ?? node.naturalKey,
    order: node.order ?? entry.index,
    requiredTier: node.requiredTier,
    published: node.published,
    visibility: node.visibility,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    languagePairId,
    description: node.description,
    authoringIdea: node.authoringIdea,
    ideaUpdatedAt: node.ideaUpdatedAt,
    cardSource: node.cardSource as unknown as JsonNode,
    cardKeys: includeCards ? refs : [],
  };
}

/** Маппит карточку. */
function mapCard(entry: IndexedNode<CardNodeV4>, languagePairId?: number): CardImportNodeDto {
  const node = entry.node;
  return {
    key: entry.ref,
    parentKey: entry.parentRef,
    title: node.title,
    slug: node.slug ?? node.naturalKey,
    order: node.order ?? entry.index,
    requiredTier: node.requiredTier,
    published: node.published,
    visibility: node.visibility,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    languagePairId,
    authoringIdea: node.authoringIdea,
    ideaUpdatedAt: node.ideaUpdatedAt,
    kind: normalizeCardKind(node.kind) ?? 'select',
    dataJson: buildCardDataJson(node),
    tags: collectCardTags(node),
    difficulty: normalizeCardDifficulty(node.difficulty ?? node.meta?.difficulty),
    scenarioKey: entry.parentRef,
  };
}

/**
 * Собирает kind-specific `dataJson` карточки.
 *
 * @remarks
 * `authoringIdea`/`ideaUpdatedAt` теперь передаются top-level полями DTO,
 * поэтому в `dataJson` остаются только kind-specific поля и `meta`.
 */
function buildCardDataJson(card: CardNodeV4): JsonNode {
  const data: Record<string, unknown> = { ...card };
  for (const key of [
    'ref',
    'naturalKey',
    'slug',
    'title',
    'order',
    'requiredTier',
    'published',
    'visibility',
    'createdAt',
    'updatedAt',
    'difficulty',
    'tags',
    'meta',
    'authoringIdea',
    'ideaUpdatedAt',
    'placeholder',
    'appearance',
    // Сырые DTO/backend-поля не должны попадать в dataJson.
    'content',
    'dataJson',
    'card_order',
  ]) {
    delete data[key];
  }

  // В dataJson остаётся только каталожный `meta` без дублей top-level полей.
  const meta = pickCardCatalogMeta(card.meta);
  if (meta) {
    data['meta'] = meta;
  }

  return data as JsonNode;
}

/**
 * Оставляет в `meta` только каталожно-фонетические поля.
 *
 * @remarks
 * `published`/`requiredTier`/`difficulty`/`tags` передаются top-level полями
 * `CardImportNodeDto`, поэтому в `dataJson.meta` они не дублируются. Legacy
 * значения читаются mapCard/collectCardTags как fallback.
 */
function pickCardCatalogMeta(
  meta: CardIndexMetaV4 | undefined,
): Record<string, unknown> | undefined {
  if (!meta) return undefined;

  const result: Record<string, unknown> = {};
  if (meta.knownLanguage !== undefined) result['knownLanguage'] = meta.knownLanguage;
  if (meta.learningLanguage !== undefined) result['learningLanguage'] = meta.learningLanguage;
  if (meta.updatedAt !== undefined) result['updatedAt'] = meta.updatedAt;
  if (meta.pinyin !== undefined) result['pinyin'] = meta.pinyin;
  if (meta.tones !== undefined) result['tones'] = meta.tones;

  return Object.keys(result).length > 0 ? result : undefined;
}

/** Сериализует `practiceSettings` в JSON-строку для backend JSONB. */
function serializePracticeSettings(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Собирает теги карточки из card.tags или card.meta.tags. */
function collectCardTags(card: CardNodeV4): string[] {
  if (Array.isArray(card.tags)) {
    return [...card.tags];
  }
  if (Array.isArray(card.meta?.tags)) {
    return [...card.meta.tags];
  }
  return [];
}
