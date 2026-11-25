/**
 * In-app import: ID-less CourseBundle v4 → доменные сущности.
 *
 * @remarks
 * Разворачивает вложенное дерево `course.programs[].lessons[].scenarios[].cards[]`
 * в плоские `Course`/`Program`/`Lesson`/`Scenario`/`Card`, генерируя локальные ID
 * для overlay/стора. File-local `ref` используется только как ключ резолва и
 * никогда не попадает в `id`.
 *
 * Два прохода:
 * 1. parent-first создание сущностей и карта `ref → localId`;
 * 2. восстановление `programIds`/`lessonIds`/`scenarioIds`, `cardSource`
 *    и `prerequisite*Ids` через карту ref.
 */

import type { Card, CardIndexMetaOverride, CardSearchCriteria } from '../../card/model';
import { normalizeCardDifficulty, normalizeCardKind } from '../../card/model/card-enums';
import type { Course, Lesson } from '../model';
import type { Program } from '../../program/model';
import type { Scenario } from '../../scenario/model';
import type { LanguagePair } from '../../language-pair/model/language-pair.types';
import type {
  CardNodeV4,
  CourseBundleV4,
  LessonNodeV4,
  ProgramNodeV4,
  ScenarioNodeV4,
} from './course-bundle.types';

/** Результат разворачивания v4-пакета. */
export type CourseBundleV4ImportResult = {
  courses: Course[];
  programs: Program[];
  lessons: Lesson[];
  scenarios: Scenario[];
  cards: Card[];
  cardIndexMeta: Record<string, CardIndexMetaOverride>;
  /** file-local ref → локальный ID. */
  refToId: Map<string, string>;
};

/** Контекст генерации локального ID для узла v4. */
export type CourseBundleV4IdContext = {
  kind: 'course' | 'program' | 'lesson' | 'scenario' | 'card';
  /** File-local ref узла. */
  ref: string;
  /** Ref родителя (для диагностики и кастомных фабрик). */
  parentRef?: string;
  /** Natural key узла, если задан в файле. */
  slug?: string;
  /** Альтернативный natural key (в т.ч. legacy ID при миграции). */
  naturalKey?: string;
  /** Заголовок узла. */
  title?: string;
};

/** Фабрика локальных ID для импорта v4. */
export type CourseBundleV4IdFactory = (context: CourseBundleV4IdContext) => string;

/** Опции импорта v4. */
export type CourseBundleV4ImportOptions = {
  /** Генератор локальных ID (по умолчанию `crypto.randomUUID()`). */
  generateId?: CourseBundleV4IdFactory;
};

/** Приводит произвольную строку к безопасной части ID. */
function toIdPart(value: string | undefined, fallback: string): string {
  const normalized = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9._~-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : fallback;
}

/** Короткий стабильный хэш (FNV-1a) для fallback-ключей. */
function shortHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Базовый ключ курса: `slug` → `naturalKey` → хэш `exportedAt`. */
export function resolveCourseBundleV4Base(bundle: CourseBundleV4): string {
  const candidate = bundle.course.slug ?? bundle.course.naturalKey;
  return toIdPart(candidate, `bundle-${shortHash(bundle.exportedAt ?? '')}`);
}

/**
 * Детерминированная фабрика ID, совместимая с CLI-импортом
 * (`scripts/import/import-course-bundle.mjs`):
 * курс = base, остальные узлы = `<base>-<ref>`.
 *
 * @param bundle — v4-пакет.
 * @returns фабрика, не зависящая от `crypto.randomUUID()`.
 */
export function createDeterministicV4IdFactory(bundle: CourseBundleV4): CourseBundleV4IdFactory {
  const base = resolveCourseBundleV4Base(bundle);
  return ({ kind, ref, naturalKey }) => {
    if (naturalKey) {
      return toIdPart(naturalKey, base);
    }
    if (kind === 'course') {
      return base;
    }
    return `${base}-${toIdPart(ref, 'node')}`;
  };
}

/** Контекст вложенности, восстанавливаемый в `criteria`. */
type ScenarioContext = {
  courseId: string;
  programId: string;
  lessonId: string;
  scenarioId: string;
};

/** Критерии без `page` — доменный тип `ScenarioCardSource`. */
type ScenarioCriteria = Omit<CardSearchCriteria, 'page'>;

/**
 * Разворачивает CourseBundle v4 в доменные сущности.
 *
 * @param bundle — валидный v4-пакет.
 * @param options — опции импорта.
 * @returns Плоские сущности + карта `ref → localId`.
 */
export function importCourseBundleV4(
  bundle: CourseBundleV4,
  options: CourseBundleV4ImportOptions = {},
): CourseBundleV4ImportResult {
  const newId = options.generateId ?? (() => crypto.randomUUID());
  const now = new Date().toISOString();
  const refToId = new Map<string, string>();

  const programs: Program[] = [];
  const lessons: Lesson[] = [];
  const scenarios: Scenario[] = [];
  const cards: Card[] = [];
  const cardIndexMeta: Record<string, CardIndexMetaOverride> = {};

  const programEntries: { ref: string; node: ProgramNodeV4; program: Program }[] = [];
  const lessonEntries: { ref: string; node: LessonNodeV4; lesson: Lesson }[] = [];

  // ── Course ───────────────────────────────────────────────────────────
  const courseRef = bundle.course.ref ?? 'c0';
  const courseId = newId({
    kind: 'course',
    ref: courseRef,
    slug: bundle.course.slug,
    naturalKey: bundle.course.naturalKey,
    title: bundle.course.title,
  });
  refToId.set(courseRef, courseId);

  const languagePair = normalizeLanguagePair(bundle.course.languagePair);
  // Вариант B: автор любого узла ниже курса наследуется от курса.
  const courseAuthor = bundle.course.author?.login ?? bundle.sourceAuthor?.login ?? 'local-user';

  const course: Course = {
    id: courseId,
    title: bundle.course.title,
    slug: bundle.course.slug ?? bundle.course.naturalKey,
    description: bundle.course.description,
    authorId: courseAuthor,
    languagePair,
    programIds: [],
    order: bundle.course.order,
    published: bundle.course.published,
    requiredTier: bundle.course.requiredTier,
    createdAt: bundle.course.createdAt,
    visibility: bundle.course.visibility,
    updatedAt: bundle.course.updatedAt ?? now,
    authoring: bundle.course.authoring,
    practiceSettings: bundle.course.practiceSettings,
  };

  // ── Проход 1: parent-first ───────────────────────────────────────────
  for (const [programIndex, programNode] of bundle.course.programs.entries()) {
    const programRef = programNode.ref ?? `p${programIndex}`;
    const programId = newId({
      kind: 'program',
      ref: programRef,
      parentRef: courseRef,
      naturalKey: programNode.naturalKey,
      title: programNode.title,
    });
    refToId.set(programRef, programId);

    const program: Program = {
      id: programId,
      slug: programNode.slug ?? programNode.naturalKey,
      courseId,
      authorId: courseAuthor,
      title: programNode.title,
      description: programNode.description,
      lessonIds: [],
      order: programNode.order ?? programIndex,
      requiredTier: programNode.requiredTier,
      published: programNode.published,
      createdAt: programNode.createdAt,
      visibility: programNode.visibility,
      updatedAt: programNode.updatedAt ?? now,
      prerequisiteProgramIds: [],
      authoringIdea: programNode.authoringIdea,
      ideaUpdatedAt: programNode.ideaUpdatedAt,
    };
    programs.push(program);
    programEntries.push({ ref: programRef, node: programNode, program });

    const programLessonIds: string[] = [];

    for (const [lessonIndex, lessonNode] of programNode.lessons.entries()) {
      const lessonRef = lessonNode.ref ?? `${programRef}/l${lessonIndex}`;
      const lessonId = newId({
        kind: 'lesson',
        ref: lessonRef,
        parentRef: programRef,
        naturalKey: lessonNode.naturalKey,
        title: lessonNode.title,
      });
      refToId.set(lessonRef, lessonId);

      const lesson: Lesson = {
        id: lessonId,
        slug: lessonNode.slug ?? lessonNode.naturalKey,
        programId,
        courseId,
        authorId: courseAuthor,
        title: lessonNode.title,
        description: lessonNode.description,
        scenarioIds: [],
        prerequisiteLessonIds: [],
        order: lessonNode.order ?? lessonIndex,
        createdAt: lessonNode.createdAt,
        visibility: lessonNode.visibility,
        updatedAt: lessonNode.updatedAt ?? now,
        published: lessonNode.published,
        requiredTier: lessonNode.requiredTier,
        authoringIdea: lessonNode.authoringIdea,
        ideaUpdatedAt: lessonNode.ideaUpdatedAt,
      };
      lessons.push(lesson);
      lessonEntries.push({ ref: lessonRef, node: lessonNode, lesson });
      programLessonIds.push(lessonId);

      const lessonScenarioIds: string[] = [];

      for (const [scenarioIndex, scenarioNode] of lessonNode.scenarios.entries()) {
        const scenarioRef = scenarioNode.ref ?? `${lessonRef}/s${scenarioIndex}`;
        const scenarioId = newId({
          kind: 'scenario',
          ref: scenarioRef,
          parentRef: lessonRef,
          naturalKey: scenarioNode.naturalKey,
          title: scenarioNode.title,
        });
        refToId.set(scenarioRef, scenarioId);

        const cardIds: string[] = [];
        for (const [cardIndex, cardNode] of (scenarioNode.cards ?? []).entries()) {
          const cardRef = cardNode.ref ?? `${scenarioRef}/c${cardIndex}`;
          const cardId = newId({
            kind: 'card',
            ref: cardRef,
            parentRef: scenarioRef,
            slug: cardNode.slug,
            naturalKey: cardNode.naturalKey,
            title: cardNode.title,
          });
          refToId.set(cardRef, cardId);

          const card = buildCard(
            cardNode,
            cardId,
            {
              courseId,
              programId,
              lessonId,
              scenarioId,
            },
            cardIndex,
          );
          cards.push(card);
          cardIndexMeta[cardId] = card.meta ?? { pinyin: null, tones: null };
          cardIds.push(cardId);
        }

        const scenario: Scenario = {
          id: scenarioId,
          slug: scenarioNode.slug ?? scenarioNode.naturalKey,
          title: scenarioNode.title,
          description: scenarioNode.description,
          authorId: courseAuthor,
          cardSource: buildCardSource(scenarioNode, cardIds, {
            courseId,
            programId,
            lessonId,
            scenarioId,
          }),
          published: scenarioNode.published,
          createdAt: scenarioNode.createdAt,
          visibility: scenarioNode.visibility,
          updatedAt: scenarioNode.updatedAt ?? now,
          requiredTier: scenarioNode.requiredTier,
          languagePair,
          courseId,
          programId,
          lessonId,
          order: scenarioNode.order ?? scenarioIndex,
          authoringIdea: scenarioNode.authoringIdea,
          ideaUpdatedAt: scenarioNode.ideaUpdatedAt,
        };
        scenarios.push(scenario);
        lessonScenarioIds.push(scenarioId);
      }

      lesson.scenarioIds = lessonScenarioIds;
    }

    program.lessonIds = programLessonIds;
  }

  // ── Detached cards (card-root под criteria-сценарием) ────────────────
  if (bundle.detachedCards && bundle.detachedCards.length > 0) {
    const scenarioEntry = [...bundle.scope.path]
      .reverse()
      .find((entry) => entry.kind === 'scenario');
    const scenarioRef = scenarioEntry?.ref;
    const scenarioId = scenarioRef ? refToId.get(scenarioRef) : scenarios[0]?.id;
    const scenario = scenarios.find((item) => item.id === scenarioId);

    if (scenario) {
      for (const [index, cardNode] of bundle.detachedCards.entries()) {
        const cardRef = cardNode.ref ?? `${scenarioRef ?? bundle.scope.ref}/d${index}`;
        const cardId = newId({
          kind: 'card',
          ref: cardRef,
          parentRef: scenarioRef ?? bundle.scope.ref,
          slug: cardNode.slug,
          naturalKey: cardNode.naturalKey,
          title: cardNode.title,
        });
        refToId.set(cardRef, cardId);

        const card = buildCard(
          cardNode,
          cardId,
          {
            courseId,
            programId: scenario.programId ?? '',
            lessonId: scenario.lessonId ?? '',
            scenarioId: scenario.id,
          },
          index,
        );
        cards.push(card);
        cardIndexMeta[cardId] = card.meta ?? { pinyin: null, tones: null };
      }
    }
  }

  // ── Проход 2: связи ──────────────────────────────────────────────────
  course.programIds = programs.map((program) => program.id);

  for (const { node, program } of programEntries) {
    program.prerequisiteProgramIds = resolveRefs(node.prerequisiteRefs, refToId);
  }

  for (const { node, lesson } of lessonEntries) {
    lesson.prerequisiteLessonIds = resolveRefs(node.prerequisiteRefs, refToId);
  }

  return {
    courses: [course],
    programs,
    lessons,
    scenarios,
    cards,
    cardIndexMeta,
    refToId,
  };
}

/** Собирает карточку с родительскими ID и нормализованной meta. */
function buildCard(
  node: CardNodeV4,
  id: string,
  parents: Omit<ScenarioContext, 'scenarioId'> & { scenarioId: string },
  order: number,
): Card {
  const rest: Record<string, unknown> = { ...node };
  delete rest['ref'];
  delete rest['naturalKey'];
  delete rest['placeholder'];
  delete rest['meta'];
  delete rest['order'];
  // Защита от сырых backend/доменных DTO в старых v4-файлах.
  delete rest['content'];
  delete rest['dataJson'];
  delete rest['card_order'];

  rest['kind'] = normalizeCardKind(node.kind) ?? 'select';
  const difficulty = normalizeCardDifficulty(node.difficulty);
  if (difficulty) {
    rest['difficulty'] = difficulty;
  } else {
    delete rest['difficulty'];
  }

  const slug = node.slug;
  const meta: CardIndexMetaOverride = { ...(node.meta ?? {}) };
  if (meta.pinyin === undefined) meta.pinyin = null;
  if (meta.tones === undefined) meta.tones = null;

  return {
    ...rest,
    id,
    ...parents,
    slug,
    order,
    meta,
  } as Card;
}

/** Восстанавливает `cardSource` из вложенных карточек и контекста. */
function buildCardSource(
  node: ScenarioNodeV4,
  cardIds: string[],
  context: ScenarioContext,
): Scenario['cardSource'] {
  const source = node.cardSource;

  if (source.mode === 'snapshot') {
    return {
      mode: 'snapshot',
      cardIds,
      criteria: {
        ...(source.criteria ?? {}),
        ...context,
      } as ScenarioCriteria,
      limit: source.limit,
      frozenAt: source.frozenAt,
    };
  }

  if (source.mode === 'criteria') {
    return {
      mode: 'criteria',
      criteria: {
        ...source.criteria,
        ...context,
      } as ScenarioCriteria,
      limit: source.limit,
      sort: source.sort,
      seed: source.seed,
    };
  }

  return { mode: 'fixed', cardIds };
}

/** Резолвит список ref в локальные ID, пропуская неизвестные. */
function resolveRefs(refs: readonly string[] | undefined, refToId: Map<string, string>): string[] {
  if (!refs || refs.length === 0) return [];
  const result: string[] = [];
  for (const ref of refs) {
    const id = refToId.get(ref);
    if (id !== undefined) result.push(id);
  }
  return result;
}

/** Нормализует языковую пару (legacy source/target). */
function normalizeLanguagePair(pair: {
  known?: string;
  learning?: string;
  source?: string;
  target?: string;
}): LanguagePair {
  return {
    known: (pair.known ?? pair.source ?? 'ru') as LanguagePair['known'],
    learning: (pair.learning ?? pair.target ?? 'en') as LanguagePair['learning'],
  };
}
