import type { CourseWithPrograms, Lesson } from '../../course/model';
import type { Scenario } from '../../scenario/model';
import type { CardBase } from '../../card/model';
import type { JourneyLocationNode, JourneyContentType } from '../../learning/model';
import { CARD_KIND_TO_CONTENT_TYPE } from '../../learning/model';
import {
  resolveCoursePracticeSettings,
  scenarioCardIds,
} from '../../course/utils/course-practice.utils';
/** Маппинг scenarioId → Scenario для быстрого доступа. */
type ScenarioMap = Map<string, Scenario>;

/**
 * Создаёт карту scenarioId → Scenario из массива сценариев.
 */
export function buildScenarioMap(scenarios: readonly Scenario[]): ScenarioMap {
  return new Map(scenarios.map((s) => [s.id, s]));
}

/**
 * Количество карточек в сценарии.
 *
 * Приоритет:
 * 1. `cardCount` из бэкенда (если есть)
 * 2. Для `fixed`/`snapshot` — длина `cardIds`
 * 3. Для `criteria` — 0 (карточки неизвестны заранее)
 */
function scenarioCardCount(scenario: Scenario | undefined): number {
  if (scenario?.cardCount !== undefined) {
    return scenario.cardCount;
  }
  return scenario ? scenarioCardIds(scenario).length : 0;
}

/**
 * Маппит CardKind → JourneyContentType.
 */
export function mapCardKindToContentType(kind: string): JourneyContentType | null {
  return CARD_KIND_TO_CONTENT_TYPE[kind] ?? null;
}

/**
 * Вычисляет уникальные типы контента из массива ID карточек.
 */
export function computeContentTypes(
  cardIds: readonly string[],
  cards: readonly CardBase[],
): JourneyContentType[] {
  const cardsById = new Map(cards.map((c) => [c.id, c]));
  const types = new Set<JourneyContentType>();

  for (const cardId of cardIds) {
    const card = cardsById.get(cardId);
    if (card) {
      const contentType = mapCardKindToContentType(card.kind);
      if (contentType) {
        types.add(contentType);
      }
    }
  }

  return [...types];
}

/**
 * Преобразует одиночный Scenario в JourneyLocationNode.
 * Используется для прямого маппинга из JSON-файлов сценариев.
 */
export function mapScenarioToNode(
  scenario: Scenario,
  options: {
    lessonId: string;
    lessonTitle: string;
    courseId: string;
    courseTitle: string;
    order: number;
    status: JourneyLocationNode['status'];
    contentTypes: JourneyContentType[];
    completionPercent: number;
    visited: boolean;
    favorite: boolean;
    blockReason: string | null;
  },
): JourneyLocationNode {
  const cardCount = scenarioCardCount(scenario);

  return {
    id: `node-${scenario.id}`,
    title: scenario.title,
    description: scenario.description ?? '',
    cardCount,
    order: options.order,
    status: options.status,
    contentTypes: options.contentTypes,
    lessonId: options.lessonId,
    lessonTitle: options.lessonTitle,
    courseId: options.courseId,
    courseTitle: options.courseTitle,
    completionPercent: options.completionPercent,
    visited: options.visited,
    favorite: options.favorite,
    blockReason: options.blockReason,
    scenarioId: scenario.id,
  };
}

/**
 * Преобразует CourseWithLessons в массив JourneyLocationNode.
 * Каждый сценарий становится отдельным узлом на карте.
 *
 * @param course — курс с загруженными уроками
 * @param scenarioMap — карта сценариев для получения title/description/cardCount
 * @param cards — массив карточек для вычисления contentTypes
 * @param hasScenarioResult — возвращает true, если сценарий завершён
 * @param hasScenarioVisit — возвращает true, если сценарий посещён
 */
export function buildJourneyNodes(
  course: CourseWithPrograms,
  scenarioMap: ScenarioMap,
  cards: readonly CardBase[],
  hasScenarioResult: (scenarioId: string) => boolean,
  hasScenarioVisit: (scenarioId: string) => boolean,
): JourneyLocationNode[] {
  // Extract all lessons from all programs
  const allLessons: Lesson[] = [];
  for (const program of course.programs) {
    for (const lesson of program.lessons ?? []) {
      allLessons.push(lesson);
    }
  }
  const sortedLessons = [...allLessons].sort((left, right) => left.order - right.order);
  const lessonsById = buildLessonsById(sortedLessons);
  const allNodes: JourneyLocationNode[] = [];

  // Уважаем practiceSettings курса: при `enforceLessonPrerequisites: false`
  // (open-режим) пререквизиты на карте не применяются — все уроки открыты.
  const enforcePrerequisites =
    resolveCoursePracticeSettings(course).enforceLessonPrerequisites !== false;

  for (const lesson of sortedLessons) {
    const isLessonUnlocked = isLessonUnlockedInternal(
      lesson,
      lessonsById,
      hasScenarioResult,
      enforcePrerequisites,
    );
    const isLessonCompleted = isLessonCompletedInternal(lesson, hasScenarioResult);

    // Порядок сценариев на карте определяется `scenario_order` (поле `order`
    // сценария), а не порядком ID в `lesson.scenarioIds` — бэкенд может вернуть
    // их в произвольном порядке. Сценарии без явного `order` сохраняют
    // исходную позицию (стабильная сортировка).
    const orderedScenarioIds = orderScenarioIds(lesson.scenarioIds, scenarioMap);

    for (let order = 0; order < orderedScenarioIds.length; order++) {
      const scenarioId = orderedScenarioIds[order];
      const hasResult = hasScenarioResult(scenarioId);
      const hasVisit = hasScenarioVisit(scenarioId);

      // Получаем данные сценария и вычисляем contentTypes
      const scenario = scenarioMap.get(scenarioId);
      const cardIds = scenario ? scenarioCardIds(scenario) : [];
      const contentTypes = computeContentTypes(cardIds, cards);

      const status = computeScenarioStatus(
        isLessonUnlocked,
        isLessonCompleted,
        hasResult,
        hasVisit,
      );

      const completedScenarios = lesson.scenarioIds.filter((id) => hasScenarioResult(id)).length;
      const completionPercent =
        lesson.scenarioIds.length > 0
          ? Math.round((completedScenarios / lesson.scenarioIds.length) * 100)
          : 0;

      const title = scenario?.title ?? `Сценарий ${order + 1}`;
      const description = scenario?.description ?? '';
      const cardCount = scenarioCardCount(scenario);

      allNodes.push({
        id: `node-${scenarioId}`,
        title,
        description,
        cardCount,
        order: lesson.order * 100 + order,
        status,
        contentTypes,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        courseId: course.id,
        courseTitle: course.title,
        completionPercent,
        visited: hasVisit,
        favorite: false,
        blockReason: isLessonUnlocked
          ? null
          : getBlockReason(lesson, sortedLessons, hasScenarioResult),
        scenarioId,
      });
    }
  }

  return allNodes;
}

/**
 * Сортирует ID сценариев урока по их `scenario_order`.
 *
 * @param scenarioIds - ID сценариев в порядке, полученном из урока.
 * @param scenarioMap - Карта загруженных сценариев с нормализованным `order`.
 * @returns Новый массив ID, отсортированный по `order`.
 * @remarks
 * Сценарии без явного `order` (например, не загрузились) помещаются в конец,
 * сохраняя исходный относительный порядок. `Array.prototype.sort` в V8 стабилен,
 * поэтому порядок для сценариев с равным `order` не меняется.
 */
function orderScenarioIds(scenarioIds: readonly string[], scenarioMap: ScenarioMap): string[] {
  return [...scenarioIds].sort((leftId, rightId) => {
    const leftOrder = scenarioMap.get(leftId)?.order;
    const rightOrder = scenarioMap.get(rightId)?.order;
    if (leftOrder == null && rightOrder == null) {
      return 0;
    }
    if (leftOrder == null) {
      return 1;
    }
    if (rightOrder == null) {
      return -1;
    }
    return leftOrder - rightOrder;
  });
}

function buildLessonsById(lessons: readonly Lesson[]): Map<string, Lesson> {
  return new Map(lessons.map((lesson) => [lesson.id, lesson]));
}

function isLessonUnlockedInternal(
  lesson: Lesson,
  lessonsById: Map<string, Lesson>,
  hasScenarioResult: (scenarioId: string) => boolean,
  enforcePrerequisites: boolean,
): boolean {
  if (!enforcePrerequisites) {
    return true;
  }

  const prerequisites = lesson.prerequisiteLessonIds ?? [];

  for (const prerequisiteId of prerequisites) {
    const prerequisite = lessonsById.get(prerequisiteId);
    if (!prerequisite) {
      return false;
    }
    if (!isLessonCompletedInternal(prerequisite, hasScenarioResult)) {
      return false;
    }
  }

  return true;
}

function isLessonCompletedInternal(
  lesson: Lesson,
  hasScenarioResult: (scenarioId: string) => boolean,
): boolean {
  if (lesson.scenarioIds.length === 0) {
    return false;
  }
  return lesson.scenarioIds.every((scenarioId) => hasScenarioResult(scenarioId));
}

function computeScenarioStatus(
  isLessonUnlocked: boolean,
  isLessonCompleted: boolean,
  hasResult: boolean,
  hasVisit: boolean,
): JourneyLocationNode['status'] {
  if (!isLessonUnlocked) {
    return 'locked';
  }
  if (isLessonCompleted) {
    return 'completed';
  }
  if (hasResult) {
    return 'in-progress';
  }
  if (hasVisit) {
    return 'visited';
  }
  return 'available';
}

function getBlockReason(
  lesson: Lesson,
  lessons: readonly Lesson[],
  hasScenarioResult: (scenarioId: string) => boolean,
): string | null {
  const lessonsById = buildLessonsById(lessons);
  const prerequisites = lesson.prerequisiteLessonIds ?? [];

  for (const prerequisiteId of prerequisites) {
    const prerequisite = lessonsById.get(prerequisiteId);
    if (!prerequisite || !isLessonCompletedInternal(prerequisite, hasScenarioResult)) {
      const title = lessons.find((item) => item.id === prerequisiteId)?.title ?? prerequisiteId;
      return `Сначала завершите урок «${title}»`;
    }
  }

  return null;
}
