/**
 * Transformer: Normalized entities → CourseBundle v2.
 *
 * @remarks
 * Преобразует извлечённые нормализованные сущности (ExtractedEntities)
 * во вложенную древовидную структуру CourseBundle v2:
 * Course → Programs → Lessons → Scenarios → Cards.
 *
 * Каждый уровень сохраняет все поля сущности + поле `order` для явного порядка.
 * Cross-entity references (courseId, programId, lessonId, scenarioId) удаляются
 * на соответствующем уровне вложенности.
 *
 * @example
 * ```typescript
 * const bundle = transformToV2(entities, { sourceAuthorId: 'local-user' });
 * // → { formatVersion: 2, exportedAt: '...', course: {...}, programs: [...] }
 * ```
 */

import type {
  CourseBundle,
  ProgramBundle,
  LessonBundle,
  ScenarioBundle,
  CardBundle,
} from '../../../../entities/course/utils/course-bundle.types';
import type { NormalizedEntity, ExtractedEntities } from '../../core/export-context';
import type { CardIndexMetaOverride } from '../../../../entities/card/model';

/** Нормализованные сущности с приведением к конкретным типам. */
type TypedEntities = ExtractedEntities & {
  courses: NormalizedEntity[];
  programs: NormalizedEntity[];
  lessons: NormalizedEntity[];
  scenarios: NormalizedEntity[];
  cards: NormalizedEntity[];
};

/**
 * Убирает поля из объекта.
 */
function omit<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: K[],
): Omit<T, K> & Record<string, unknown> {
  const result = { ...obj };
  for (const key of keys) {
    delete result[key];
  }
  return result as Omit<T, K> & Record<string, unknown>;
}

/** Опции трансформации в v2. */
export type TransformToV2Options = {
  /** ID автора экспорта (из localStorage). */
  sourceAuthorId?: string;
};

/**
 * Преобразует извлечённые сущности в CourseBundle v2.
 *
 * @param entities — извлечённые нормализованные сущности из pipeline.
 * @param options — опции трансформации.
 * @returns CourseBundle v2 (вложенная древовидная структура).
 */
export function transformToV2(
  entities: TypedEntities,
  options: TransformToV2Options = {},
): CourseBundle {
  const { courses, programs, lessons, scenarios, cards } = entities;
  const { sourceAuthorId } = options;

  // Извлекаем единственный курс (зависит от dependency closure — экспортируется только один курс)
  const courseEntity = courses[0];
  if (!courseEntity) {
    throw new Error('Course is required for v2 export');
  }

  const course = courseEntity.data as Record<string, unknown>;

  // Строим маппинги для быстрого доступа
  const programsMap = buildMap(programs);
  const lessonsMap = buildMap(lessons);
  const scenariosMap = buildMap(scenarios);
  const cardsMap = buildMap(cards);

  // Собираем meta для карточек из cardIndexMeta (если есть в данных)
  const cardMetaMap = extractCardMeta(cards);

  // Строим programs bundle
  const programBundles = buildProgramBundles(
    course as Record<string, unknown>,
    programsMap,
    lessonsMap,
    scenariosMap,
    cardsMap,
    cardMetaMap,
  );

  return {
    formatVersion: 2,
    exportedAt: new Date().toISOString(),
    sourceAuthorId,
    course: course as CourseBundle['course'],
    programs: programBundles,
  };
}

/**
 * Строит маппинг id → entity для быстрого доступа.
 */
function buildMap(entities: NormalizedEntity[]): Map<string, NormalizedEntity> {
  const map = new Map<string, NormalizedEntity>();
  for (const entity of entities) {
    map.set(entity.id, entity);
  }
  return map;
}

/**
 * Извлекает meta для карточек из данных (если есть cardIndexMeta).
 */
function extractCardMeta(cards: NormalizedEntity[]): Map<string, CardIndexMetaOverride> {
  const metaMap = new Map<string, CardIndexMetaOverride>();
  for (const card of cards) {
    const data = card.data as Record<string, unknown>;
    const meta = data?.['meta'] as CardIndexMetaOverride | undefined;
    if (meta) {
      metaMap.set(card.id, meta);
    }
  }
  return metaMap;
}

/**
 * Строит ProgramBundle массив из маппинга программ.
 */
function buildProgramBundles(
  course: Record<string, unknown>,
  programsMap: Map<string, NormalizedEntity>,
  lessonsMap: Map<string, NormalizedEntity>,
  scenariosMap: Map<string, NormalizedEntity>,
  cardsMap: Map<string, NormalizedEntity>,
  cardMetaMap: Map<string, CardIndexMetaOverride>,
): ProgramBundle[] {
  const programIds = (course['programIds'] as string[]) ?? [];
  const bundles: ProgramBundle[] = [];

  for (let order = 0; order < programIds.length; order++) {
    const programId = programIds[order];
    const programEntity = programsMap.get(programId);
    if (!programEntity) {
      continue;
    }

    const programData = programEntity.data as Record<string, unknown>;
    // Удаляем courseId — контекст известен из родителя (Course)
    const programWithoutCourseId = omit(programData, ['courseId']);

    // Строим lessons bundle
    const lessonBundles = buildLessonBundles(
      programData,
      lessonsMap,
      scenariosMap,
      cardsMap,
      cardMetaMap,
    );

    bundles.push({
      program: programWithoutCourseId as ProgramBundle['program'],
      order,
      lessons: lessonBundles,
    });
  }

  return bundles;
}

/**
 * Строит LessonBundle массив из маппинга уроков.
 */
function buildLessonBundles(
  programData: Record<string, unknown>,
  lessonsMap: Map<string, NormalizedEntity>,
  scenariosMap: Map<string, NormalizedEntity>,
  cardsMap: Map<string, NormalizedEntity>,
  cardMetaMap: Map<string, CardIndexMetaOverride>,
): LessonBundle[] {
  const bundles: LessonBundle[] = [];

  // Собираем уроки из lessonIds (если есть) или из программных данных
  const lessonIds = (programData['lessonIds'] as string[]) ?? [];
  for (let order = 0; order < lessonIds.length; order++) {
    const lessonId = lessonIds[order];
    const lessonEntity = lessonsMap.get(lessonId);
    if (!lessonEntity) {
      continue;
    }

    const lessonData = lessonEntity.data as Record<string, unknown>;
    // Удаляем programId и courseId — контекст известен из родителя
    const lessonWithoutRefs = omit(lessonData, ['programId', 'courseId']);

    // Собираем scenarioIds из lessonData
    const lessonScenarioIds = (lessonData['scenarioIds'] as string[]) ?? [];

    const scenarioBundles = buildScenarioBundles(
      lessonScenarioIds,
      scenariosMap,
      cardsMap,
      cardMetaMap,
    );

    bundles.push({
      lesson: lessonWithoutRefs as LessonBundle['lesson'],
      order,
      scenarios: scenarioBundles,
    });
  }

  return bundles;
}

/**
 * Строит ScenarioBundle массив из списка scenarioIds.
 */
function buildScenarioBundles(
  scenarioIds: string[],
  scenariosMap: Map<string, NormalizedEntity>,
  cardsMap: Map<string, NormalizedEntity>,
  cardMetaMap: Map<string, CardIndexMetaOverride>,
): ScenarioBundle[] {
  const bundles: ScenarioBundle[] = [];

  for (let order = 0; order < scenarioIds.length; order++) {
    const scenarioId = scenarioIds[order];
    const scenarioEntity = scenariosMap.get(scenarioId);
    if (!scenarioEntity) {
      continue;
    }

    const scenarioData = scenarioEntity.data as Record<string, unknown>;
    // Удаляем lessonId, courseId, programId — контекст известен из родителя
    const scenarioWithoutRefs = omit(scenarioData, ['lessonId', 'courseId', 'programId']);

    // Собираем cards из cardSource.cardIds
    const cardIds = extractCardIdsFromSource(scenarioData);

    const cardBundles = buildCardBundles(cardIds, cardsMap, cardMetaMap);

    bundles.push({
      scenario: scenarioWithoutRefs as ScenarioBundle['scenario'],
      order,
      cards: cardBundles,
    });
  }

  return bundles;
}

/**
 * Извлекает card IDs из cardSource сценария.
 */
function extractCardIdsFromSource(scenarioData: Record<string, unknown>): string[] {
  const cardSource = scenarioData['cardSource'] as Record<string, unknown> | undefined;
  if (!cardSource) {
    return [];
  }

  // Fixed card source: { type: 'fixed', cardIds: [...] }
  const cardIds = (cardSource['cardIds'] as string[]) ?? [];
  if (cardIds.length > 0) {
    return cardIds;
  }

  // Fallback: direct cardIds on scenario
  return (scenarioData['cardIds'] as string[]) ?? [];
}

/**
 * Строит CardBundle массив из списка card IDs.
 */
function buildCardBundles(
  cardIds: string[],
  cardsMap: Map<string, NormalizedEntity>,
  cardMetaMap: Map<string, CardIndexMetaOverride>,
): CardBundle[] {
  const bundles: CardBundle[] = [];

  for (let order = 0; order < cardIds.length; order++) {
    const cardId = cardIds[order];
    const cardEntity = cardsMap.get(cardId);
    if (!cardEntity) {
      continue;
    }

    const cardData = cardEntity.data as Record<string, unknown>;
    // Удаляем все cross-entity references — контекст известен из родителя
    const cardWithoutRefs = omit(cardData, ['courseId', 'lessonId', 'scenarioId', 'programId']);

    // Meta: объединяем card.meta (из cardData) и cardIndexMeta
    const meta = cardMetaMap.get(cardId) ?? (cardData['meta'] as CardIndexMetaOverride) ?? {};

    bundles.push({
      card: cardWithoutRefs as CardBundle['card'],
      order,
      meta,
    });
  }

  return bundles;
}
