import type { Card } from '../../card/model';
import { isCardDifficulty, isCardKind } from '../../card/model/card-enums';
import type { Lesson } from '../model';
import type { Program } from '../../program/model';
import type { Scenario } from '../../scenario/model';
import type { CardIndexMetaOverride } from '../../card/model';
import type { ToneMark } from '../../phonetic/model/phonetic-content.types';
import type {
  CardNodeV4,
  CourseBundle,
  CourseBundleValidation,
  CourseBundleV1,
  CourseBundleV4,
  CourseBundleTyped,
  LessonNodeV4,
  ProgramNodeV4,
  ScenarioNodeV4,
} from './course-bundle.types';

// ──────────────────────────────────────────────
// Экспорт (collectCourseBundle) — формат v2
// ──────────────────────────────────────────────

/**
 * Собирает самодостаточный CourseBundle v2 для переданного courseId.
 *
 * Обходит граф: Course → Program → Lesson → Scenario → Card,
 * проверяет замкнутость всех ссылок и отсутствие criteria-сценариев.
 *
 * @param courseId    ID курса из resolved catalog
 * @param courses     Разрешённые курсы (seed + overlay)
 * @param programs    Разрешённые программы (seed + overlay)
 * @param lessons     Разрешённые уроки (seed + overlay)
 * @param scenarios   Все сценарии (seed + overlay, resolved)
 * @param cards       Все карточки (seed + overlay, resolved)
 * @param cardIndexMeta Мета-информация из user-content-overlay
 * @returns Пакет или null с описанием ошибки
 */
export function collectCourseBundle(
  courseId: string,
  // Курсы из бандла могут не иметь пары (`CourseExportCourse`) — для v2-сборки
  // она не используется, а `Course` сюда по-прежнему подходит.
  courses: readonly import('../repository/course-catalog.port').CourseExportCourse[],
  programs: readonly import('../../program/model').Program[],
  lessons: readonly import('../model').Lesson[],
  scenarios: readonly Scenario[],
  cards: readonly Card[],
  cardIndexMeta: Record<string, CardIndexMetaOverride>,
): { bundle: CourseBundle; errors: readonly string[] } | null {
  const errors: string[] = [];

  // 1. Найти курс. Сравниваем ID как строки: backend может вернуть числовой
  // BIGINT, а `courseId` приходит из UI строкой (и наоборот). Дополнительно
  // пробуем slug и единственный курс в бандле: endpoint `/courses/{id}/bundle`
  // всегда отдаёт ровно запрошенный курс, даже если представление ID отличается.
  const course =
    courses.find((c) => String(c.id) === String(courseId)) ??
    courses.find((c) => c.slug != null && String(c.slug) === String(courseId)) ??
    (courses.length === 1 ? courses[0] : undefined);
  if (!course) {
    errors.push(`Курс ${courseId} не найден в каталоге`);
    return { bundle: null as unknown as CourseBundle, errors };
  }

  // 1a. Пара курса обязательна: v2-пакет не должен молча получить `ru/en`.
  const languagePair = course.languagePair;
  if (!languagePair) {
    errors.push(
      `Курс «${course.title}» (${courseId}) не имеет языковой пары. ` +
        'Задайте пару курса перед экспортом.',
    );
    return { bundle: null as unknown as CourseBundle, errors };
  }

  // 2. Собрать программы. Если бандл не отдал `programIds`, выводим их из
  // `program.courseId` — иначе курс с программами выглядел бы пустым.
  const declaredProgramIds =
    course.programIds && course.programIds.length > 0
      ? course.programIds
      : programs
          .filter((program) => String(program.courseId) === String(courseId))
          .map((program) => program.id);

  const programsList: Program[] = [];
  for (const programId of declaredProgramIds) {
    const program = programs.find((p) => String(p.id) === String(programId));
    if (!program) {
      errors.push(`Программа ${programId} не найдена в каталоге`);
      continue;
    }
    programsList.push(program);
  }

  if (programsList.length === 0) {
    errors.push(`Курс ${courseId} не содержит программ`);
    return { bundle: null as unknown as CourseBundle, errors };
  }

  // 3. Собрать уроки из программ
  const lessonsList: Lesson[] = [];
  for (const program of programsList) {
    for (const lessonId of program.lessonIds ?? []) {
      const lesson = lessons.find((l) => String(l.id) === String(lessonId));
      if (!lesson) {
        errors.push(`Урок ${lessonId} не найден в каталоге`);
        continue;
      }
      lessonsList.push(lesson);
    }
  }

  if (lessonsList.length === 0) {
    errors.push(`Курс ${courseId} не содержит уроков`);
    return { bundle: null as unknown as CourseBundle, errors };
  }

  // 4. Собрать сценарии
  const scenarioIds = new Set<string>();
  for (const lesson of lessonsList) {
    for (const sid of lesson.scenarioIds) {
      scenarioIds.add(sid);
    }
  }

  const bundleScenarios: Scenario[] = [];
  for (const sid of scenarioIds) {
    const scenario = scenarios.find((s) => String(s.id) === String(sid));
    if (!scenario) {
      errors.push(`Сценарий ${sid} не найден`);
      continue;
    }

    // 4a. Запрет criteria-сценариев
    if (scenario.cardSource.mode === 'criteria') {
      errors.push(
        `Сценарий «${scenario.title}» (${sid}) использует criteria-режим. ` +
          `Переведите его в fixed или snapshot перед экспортом.`,
      );
      continue;
    }

    bundleScenarios.push(scenario);
  }

  // 5. Собрать карточки
  const cardIds = new Set<string>();
  for (const scenario of bundleScenarios) {
    if (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot') {
      const ids = scenario.cardSource.cardIds;
      if (ids) {
        for (const cid of ids) {
          cardIds.add(cid);
        }
      }
    }
  }

  const bundleCards: Card[] = [];
  for (const cid of cardIds) {
    const card = cards.find((c) => String(c.id) === String(cid));
    if (!card) {
      errors.push(`Карточка ${cid} не найдена`);
      continue;
    }
    bundleCards.push(card);
  }

  // 6. Собрать cardIndexMeta + извлечь pinyin/tones из card.promptLexeme
  function extractPinyin(card: Card): string | null {
    const lexeme = (card as Record<string, unknown>)['promptLexeme'] as
      { pinyin?: string } | undefined;
    return lexeme?.pinyin ?? null;
  }

  function extractTones(card: Card): readonly ToneMark[] | null {
    const lexeme = (card as Record<string, unknown>)['promptLexeme'] as
      { tones?: readonly ToneMark[] } | undefined;
    // Если promptLexeme отсутствует — возвращаем null (не undefined)
    if (!lexeme) return null;
    // Если tones есть — возвращаем; если undefined — null
    return lexeme.tones ?? null;
  }

  const bundleMeta: Record<string, CardIndexMetaOverride> = {};
  for (const cid of cardIds) {
    const card = cards.find((c) => String(c.id) === String(cid));
    if (!card) {
      continue;
    }
    const baseMeta = card.meta ?? cardIndexMeta[cid];
    if (!baseMeta) {
      errors.push(
        `Мета-информация для карточки ${cid} не найдена (нет в card.meta и user-content-overlay)`,
      );
      continue;
    }
    // pinyin / tones — обязательные поля формата v2
    // Приоритет: card.meta > cardIndexMeta > extract из card > null
    const meta: CardIndexMetaOverride = {
      ...baseMeta,
      pinyin: baseMeta.pinyin ?? extractPinyin(card) ?? null,
      tones: baseMeta.tones ?? extractTones(card) ?? null,
    };
    bundleMeta[cid] = meta;
  }

  if (errors.length > 0) {
    return { bundle: null as unknown as CourseBundle, errors };
  }

  // 7. Построить вложенную структуру v2
  const scenarioMap = new Map(bundleScenarios.map((s) => [s.id, s]));
  const cardMap = new Map(bundleCards.map((c) => [c.id, c]));

  const bundledLessons: import('./course-bundle.types').LessonBundle[] = [];
  for (const lesson of lessonsList) {
    const bundledScenarios: import('./course-bundle.types').ScenarioBundle[] = [];
    for (const sid of lesson.scenarioIds) {
      const scenario = scenarioMap.get(sid);
      if (!scenario) continue;

      const bundledCards: import('./course-bundle.types').CardBundle[] = [];
      if (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot') {
        const ids = scenario.cardSource.cardIds;
        if (ids) {
          for (const cid of ids) {
            const card = cardMap.get(cid);
            const meta = card ? bundleMeta[cid] : undefined;
            if (card && meta) {
              // Remove cross-entity references from card
              /* eslint-disable @typescript-eslint/no-unused-vars */
              const {
                courseId: _cc,
                lessonId: _cl,
                scenarioId: _cs,
                programId: _cp,
                ...cardClean
              } = card;
              /* eslint-enable @typescript-eslint/no-unused-vars */
              bundledCards.push({
                card: {
                  ...cardClean,
                  authorId: card.authorId,
                  slug: card.slug,
                  published: card.published ?? true,
                  requiredTier: card.requiredTier,
                  order: card.order ?? bundledCards.length,
                },
                order: card.order ?? bundledCards.length,
                meta,
              });
            }
          }
        }
      }

      // Remove cross-entity references from scenario
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { lessonId: _sl, courseId: _sc, programId: _sp, ...scenarioClean } = scenario;
      bundledScenarios.push({
        scenario: {
          ...scenarioClean,
          authorId: scenario.authorId,
          published: scenario.published ?? true,
          requiredTier: scenario.requiredTier,
        },
        order: scenario.order ?? bundledScenarios.length,
        cards: bundledCards,
      });
    }

    // Remove cross-entity references from lesson
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { programId: _lp, courseId: _lc, ...lessonClean } = lesson;
    bundledLessons.push({
      lesson: {
        ...lessonClean,
        authorId: lesson.authorId,
        published: lesson.published ?? true,
        requiredTier: lesson.requiredTier,
      },
      order: lesson.order ?? bundledLessons.length,
      scenarios: bundledScenarios,
    });
  }

  const bundledPrograms: import('./course-bundle.types').ProgramBundle[] = [];
  for (const program of programsList) {
    const programLessons: import('./course-bundle.types').LessonBundle[] = [];
    for (const lessonId of program.lessonIds ?? []) {
      const lesson = bundledLessons.find((l) => String(l.lesson.id) === String(lessonId));
      if (lesson) {
        programLessons.push(lesson);
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { courseId: _programCourseId, ...programWithoutRef } = program;
    bundledPrograms.push({
      program: {
        ...programWithoutRef,
        prerequisiteProgramIds: program.prerequisiteProgramIds ?? [],
        published: program.published ?? true,
        requiredTier: program.requiredTier,
      },
      order: program.order ?? bundledPrograms.length,
      lessons: programLessons,
    });
  }

  return {
    bundle: {
      formatVersion: 2,
      exportedAt: new Date().toISOString(),
      sourceAuthorId: course.authorId,
      course: {
        ...course,
        languagePair,
        // Гарантируем presence обязательных полей v2
        authorId: course.authorId ?? course.authorId,
        slug: course.slug,
        order: course.order,
        practiceSettings: course.practiceSettings ?? { mode: 'guided' },
        authoring: {
          ...course.authoring,
          // Гарантируем presence authoring полей
          idea: course.authoring?.idea ?? '',
          status: course.authoring?.status ?? 'draft',
          materializedAt: course.authoring?.materializedAt,
          lastError: course.authoring?.lastError ?? null,
        },
      },
      programs: bundledPrograms,
    },
    errors: [],
  };
}

// ──────────────────────────────────────────────
// Валидация (validateCourseBundle) — v1 и v2
// ──────────────────────────────────────────────

/**
 * Валидирует CourseBundle перед экспортом/импортом.
 * Поддерживает формат v1 (плоские массивы) и v2 (вложенная структура).
 */
export function validateCourseBundle(bundle: CourseBundleTyped): CourseBundleValidation {
  const errors: string[] = [];

  // Narrow the type using a type guard
  const isV1 = (b: CourseBundleTyped): b is CourseBundleV1 => b.formatVersion === 1;
  const isV2 = (b: CourseBundleTyped): b is CourseBundle => b.formatVersion === 2;
  const isV4 = (b: CourseBundleTyped): b is CourseBundleV4 => b.formatVersion === 4;

  if (isV1(bundle)) {
    return validateCourseBundleV1(bundle);
  }

  if (isV2(bundle)) {
    return validateCourseBundleV2(bundle);
  }

  if (isV4(bundle)) {
    return validateCourseBundleV4(bundle);
  }

  // At this point, bundle is CourseBundleTyped with unknown formatVersion
  const unknownVersion = (bundle as unknown as { formatVersion: number }).formatVersion;
  errors.push(`Неподдерживаемая версия формата: ${unknownVersion}`);
  return { valid: false, errors };
}

// ──────────────────────────────────────────────
// Валидация v4 — ID-less контракт
// ──────────────────────────────────────────────

/** Грамматика file-local ref. */
const V4_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._~-]*(\/[A-Za-z0-9][A-Za-z0-9._~-]*)*$/;

/** Запрещённые ID-подобные ключи на доменных уровнях. */
const V4_ID_FIELD_RE = /^id$|Id$|Ids$/;

/** ISO 8601 timestamp (допускается `Z` или числовой offset). */
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Ошибка с путём до поля. */
function v4Error(code: string, path: string, message?: string): string {
  return message ? `${code}: ${path} — ${message}` : `${code}: ${path}`;
}

/** Проверяет, что timestamp — валидная ISO 8601-строка. */
function isIsoTimestamp(value: unknown): boolean {
  return (
    typeof value === 'string' && ISO_TIMESTAMP_RE.test(value) && !Number.isNaN(Date.parse(value))
  );
}

/**
 * Валидирует CourseBundle v4 по ID-less контракту.
 *
 * @param bundle — v4-пакет.
 * @returns Результат с кодами ошибок (`V4_ID_FIELD`, `V4_DUPLICATE_REF` и т.п.).
 */
export function validateCourseBundleV4(bundle: CourseBundleV4): CourseBundleValidation {
  const errors: string[] = [];

  if (bundle.formatVersion !== 4) {
    errors.push(v4Error('V4_UNSUPPORTED_VERSION', 'formatVersion', 'ожидается 4'));
  }

  if (!bundle.exportedAt) {
    errors.push('Отсутствует дата экспорта');
  }

  // 1. Запрет ID-полей только на доменных уровнях. JSONB
  //    (`practiceSettings`, `authoring`, `cardSource.criteria`), `meta`
  //    и kind-specific поля карточки могут содержать пользовательские
  //    ключи вроде `defaultLessonId` — это не нарушение контракта.
  for (const path of collectV4DomainIdFieldPaths(bundle)) {
    errors.push(v4Error('V4_ID_FIELD', path));
  }

  // 2. Сбор и проверка ref (уникальность + грамматика), slug и timestamps.
  const allRefs = new Set<string>();
  const duplicateRefs = new Set<string>();
  const slugPaths = new Map<string, string>();
  const programNodes: { node: ProgramNodeV4; path: string; ref: string }[] = [];
  const lessonNodes: { node: LessonNodeV4; path: string; ref: string }[] = [];

  const registerRef = (explicit: string | undefined, fallback: string, path: string): string => {
    const ref = explicit ?? fallback;
    if (!V4_REF_RE.test(ref) || ref.length > 256) {
      errors.push(v4Error('V4_INVALID_REF', path, ref));
    }
    if (allRefs.has(ref)) {
      duplicateRefs.add(ref);
    } else {
      allRefs.add(ref);
    }
    return ref;
  };

  const registerSlug = (slug: string | undefined, path: string): void => {
    if (!slug) return;
    const existingPath = slugPaths.get(slug);
    if (existingPath !== undefined) {
      errors.push(v4Error('V4_DUPLICATE_SLUG', path, slug));
      return;
    }
    slugPaths.set(slug, path);
  };

  const checkTimestamp = (value: unknown, path: string): void => {
    if (value === undefined || value === null) return;
    if (!isIsoTimestamp(value)) {
      errors.push(v4Error('V4_INVALID_TIMESTAMP', path));
    }
  };

  const collectCard = (card: CardNodeV4, fallbackRef: string, path: string): void => {
    registerRef(card.ref, fallbackRef, path);
    registerSlug(card.slug ?? card.naturalKey, path);
    checkTimestamp(card.createdAt, `${path}.createdAt`);
    checkTimestamp(card.updatedAt, `${path}.updatedAt`);
    if (!isCardKind(card.kind)) {
      errors.push(v4Error('V4_INVALID_CARD_KIND', `${path}.kind`, String(card.kind)));
    }
    if (card.difficulty !== undefined && !isCardDifficulty(card.difficulty)) {
      errors.push(
        v4Error('V4_INVALID_CARD_DIFFICULTY', `${path}.difficulty`, String(card.difficulty)),
      );
    }
    if (card.placeholder !== true) {
      if (!card.meta) {
        errors.push(v4Error('V4_META_REQUIRED', `${path}.meta`));
      } else {
        if (!('pinyin' in card.meta)) {
          errors.push(v4Error('V4_META_REQUIRED', `${path}.meta.pinyin`));
        }
        if (!('tones' in card.meta)) {
          errors.push(v4Error('V4_META_REQUIRED', `${path}.meta.tones`));
        }
      }
    }
  };

  const collectScenario = (scenario: ScenarioNodeV4, fallbackRef: string, path: string): void => {
    const scenarioRef = registerRef(scenario.ref, fallbackRef, path);
    registerSlug(scenario.slug ?? scenario.naturalKey, path);
    checkTimestamp(scenario.createdAt, `${path}.createdAt`);
    checkTimestamp(scenario.updatedAt, `${path}.updatedAt`);
    const source = scenario.cardSource;
    if (source.mode === 'criteria' && source.resolvable !== false) {
      errors.push(v4Error('V4_INVALID_CRITERIA', `${path}.cardSource`));
    }
    if (source.mode === 'snapshot' && !source.frozenAt) {
      errors.push(v4Error('V4_INVALID_SNAPSHOT', `${path}.cardSource`));
    }
    scenario.cards.forEach((card, index) => {
      collectCard(card, `${scenarioRef}/c${index}`, `${path}.cards[${index}]`);
    });
  };

  const courseRef = registerRef(bundle.course.ref, 'c0', 'course');
  registerSlug(bundle.course.slug ?? bundle.course.naturalKey, 'course');
  checkTimestamp(bundle.course.createdAt, 'course.createdAt');
  checkTimestamp(bundle.course.updatedAt, 'course.updatedAt');

  // 2a. Языковая пара курса обязательна: дефолт `ru/en` в v4 запрещён.
  const coursePair = bundle.course.languagePair;
  const known = typeof coursePair?.known === 'string' ? coursePair.known.trim() : '';
  const learning = typeof coursePair?.learning === 'string' ? coursePair.learning.trim() : '';
  if (!known || !learning) {
    errors.push(v4Error('V4_LANGUAGE_PAIR_REQUIRED', 'course.languagePair'));
  } else if (known === learning) {
    errors.push(
      v4Error('V4_LANGUAGE_PAIR_INVALID', 'course.languagePair', 'known и learning совпадают'),
    );
  }

  bundle.course.programs.forEach((program, programIndex) => {
    const programPath = `course.programs[${programIndex}]`;
    const programRef = registerRef(program.ref, `p${programIndex}`, programPath);
    registerSlug(program.slug ?? program.naturalKey, programPath);
    checkTimestamp(program.createdAt, `${programPath}.createdAt`);
    checkTimestamp(program.updatedAt, `${programPath}.updatedAt`);
    programNodes.push({ node: program, path: programPath, ref: programRef });

    program.lessons.forEach((lesson, lessonIndex) => {
      const lessonPath = `course.programs[${programIndex}].lessons[${lessonIndex}]`;
      const lessonRef = registerRef(lesson.ref, `${programRef}/l${lessonIndex}`, lessonPath);
      registerSlug(lesson.slug ?? lesson.naturalKey, lessonPath);
      checkTimestamp(lesson.createdAt, `${lessonPath}.createdAt`);
      checkTimestamp(lesson.updatedAt, `${lessonPath}.updatedAt`);
      lessonNodes.push({ node: lesson, path: lessonPath, ref: lessonRef });

      lesson.scenarios.forEach((scenario, scenarioIndex) => {
        collectScenario(
          scenario,
          `${lessonRef}/s${scenarioIndex}`,
          `${lessonPath}.scenarios[${scenarioIndex}]`,
        );
      });
    });
  });

  // detachedCards: ref `.../d{i}` от ref сценария-родителя.
  const scenarioEntry = [...bundle.scope.path].reverse().find((entry) => entry.kind === 'scenario');
  const detachedParentRef = scenarioEntry?.ref ?? bundle.scope.ref;
  (bundle.detachedCards ?? []).forEach((card, index) => {
    collectCard(card, `${detachedParentRef}/d${index}`, `detachedCards[${index}]`);
  });

  for (const ref of duplicateRefs) {
    errors.push(v4Error('V4_DUPLICATE_REF', ref));
  }

  // 3. externalReferences: обязательные поля + индекс для dangling-проверки.
  //    Ключ — `relation:slug|title`, чтобы разрешить «висячий» ref только при
  //    наличии явной внешней записи с тем же natural key.
  const externalKeysByFromRef = new Map<string, Set<string>>();
  (bundle.externalReferences ?? []).forEach((externalRef, index) => {
    const externalPath = `externalReferences[${index}]`;
    if (!externalRef.fromRef) {
      errors.push(v4Error('V4_INVALID_EXTERNAL_REF', `${externalPath}.fromRef`));
    }
    const naturalKey = externalRef.slug ?? externalRef.title;
    if (!naturalKey) {
      errors.push(v4Error('V4_INVALID_EXTERNAL_REF', externalPath, 'нужен slug или title'));
    }
    if (externalRef.fromRef && naturalKey) {
      const keys = externalKeysByFromRef.get(externalRef.fromRef) ?? new Set<string>();
      keys.add(`${externalRef.relation}:${naturalKey}`);
      externalKeysByFromRef.set(externalRef.fromRef, keys);
    }
  });

  const hasExternalKey = (fromRef: string, relation: string, ref: string): boolean =>
    externalKeysByFromRef.get(fromRef)?.has(`${relation}:${ref}`) ?? false;

  // 4. Dangling prerequisite refs: допустимы только при наличии
  //    соответствующей записи в externalReferences.
  for (const { node, path, ref: nodeRef } of programNodes) {
    for (const ref of node.prerequisiteRefs ?? []) {
      if (!allRefs.has(ref) && !hasExternalKey(nodeRef, 'prerequisiteProgram', ref)) {
        errors.push(v4Error('V4_DANGLING_REF', `${path}.prerequisiteRefs`, ref));
      }
    }
  }
  for (const { node, path, ref: nodeRef } of lessonNodes) {
    for (const ref of node.prerequisiteRefs ?? []) {
      if (!allRefs.has(ref) && !hasExternalKey(nodeRef, 'prerequisiteLesson', ref)) {
        errors.push(v4Error('V4_DANGLING_REF', `${path}.prerequisiteRefs`, ref));
      }
    }
  }

  // 4. scope/root согласованность.
  if (bundle.scope.kind !== bundle.root.kind || bundle.scope.ref !== bundle.root.ref) {
    errors.push(v4Error('V4_SCOPE_MISMATCH', 'scope/root'));
  }
  const pathEntries = bundle.scope.path;
  const lastEntry = pathEntries[pathEntries.length - 1];
  if (!lastEntry || lastEntry.kind !== bundle.root.kind || lastEntry.ref !== bundle.root.ref) {
    errors.push(v4Error('V4_SCOPE_MISMATCH', 'scope.path'));
  }
  const expectedAncestors = pathEntries.slice(0, -1);
  if (
    expectedAncestors.length !== bundle.scope.ancestors.length ||
    expectedAncestors.some(
      (entry, index) =>
        entry.kind !== bundle.scope.ancestors[index]?.kind ||
        entry.ref !== bundle.scope.ancestors[index]?.ref,
    )
  ) {
    errors.push(v4Error('V4_SCOPE_MISMATCH', 'scope.ancestors'));
  }
  if (!allRefs.has(bundle.root.ref) && courseRef !== bundle.root.ref) {
    errors.push(v4Error('V4_SCOPE_MISMATCH', 'root.ref', bundle.root.ref));
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Собирает пути до ID-ключей на доменных уровнях v4.
 *
 * @remarks
 * Не рекурсирует в `practiceSettings`, `authoring`, `cardSource.criteria`,
 * `meta` и kind-specific поля карточки: там ID-подобные ключи могут быть
 * пользовательскими данными, а не нарушением ID-less контракта.
 */
function collectV4DomainIdFieldPaths(bundle: CourseBundleV4): string[] {
  const out: string[] = [];

  const checkShallow = (value: unknown, path: string): void => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    for (const key of Object.keys(value as Record<string, unknown>)) {
      if (V4_ID_FIELD_RE.test(key)) {
        out.push(path ? `${path}.${key}` : key);
      }
    }
  };

  checkShallow(bundle.course, 'course');
  bundle.course.programs.forEach((program, programIndex) => {
    const programPath = `course.programs[${programIndex}]`;
    checkShallow(program, programPath);
    program.lessons.forEach((lesson, lessonIndex) => {
      const lessonPath = `${programPath}.lessons[${lessonIndex}]`;
      checkShallow(lesson, lessonPath);
      lesson.scenarios.forEach((scenario, scenarioIndex) => {
        const scenarioPath = `${lessonPath}.scenarios[${scenarioIndex}]`;
        checkShallow(scenario, scenarioPath);
        scenario.cards.forEach((card, cardIndex) => {
          checkShallow(card, `${scenarioPath}.cards[${cardIndex}]`);
        });
      });
    });
  });

  (bundle.detachedCards ?? []).forEach((card, index) => {
    checkShallow(card, `detachedCards[${index}]`);
  });

  checkShallow(bundle.scope, 'scope');
  bundle.scope.path.forEach((entry, index) => checkShallow(entry, `scope.path[${index}]`));
  bundle.scope.ancestors.forEach((entry, index) =>
    checkShallow(entry, `scope.ancestors[${index}]`),
  );
  checkShallow(bundle.root, 'root');
  (bundle.externalReferences ?? []).forEach((external, index) => {
    checkShallow(external, `externalReferences[${index}]`);
  });
  if (bundle.stats) checkShallow(bundle.stats, 'stats');
  if (bundle.sourceAuthor) checkShallow(bundle.sourceAuthor, 'sourceAuthor');

  return out;
}

function validateCourseBundleV1(bundle: CourseBundleV1): CourseBundleValidation {
  const errors: string[] = [];

  if (!bundle.exportedAt) {
    errors.push('Отсутствует дата экспорта');
  }

  if (bundle.course.courses.length !== 1) {
    errors.push(`Пакет должен содержать ровно 1 курс, найдено: ${bundle.course.courses.length}`);
  }

  const course = bundle.course.courses[0];
  if (!course) {
    errors.push('Курс не найден в пакете');
    return { valid: false, errors };
  }

  // Проверить программы
  const bundleProgramIds = new Set(bundle.course.programs.map((p) => p.id));
  for (const programId of course.programIds) {
    if (!bundleProgramIds.has(programId)) {
      errors.push(`Программа ${programId} указана в курсе, но отсутствует в пакете`);
    }
  }

  // Собрать все уроки из программ
  const bundleLessonIds = new Set(bundle.course.lessons.map((l) => l.id));
  const allPrograms = bundle.course.programs;
  for (const program of allPrograms) {
    for (const lessonId of program.lessonIds ?? []) {
      if (!bundleLessonIds.has(lessonId)) {
        errors.push(`Урок ${lessonId} указан в программе, но отсутствует в пакете`);
      }
    }
  }

  // Проверить сценарии
  const allScenarioIds = new Set<string>();
  for (const lesson of bundle.course.lessons) {
    for (const sid of lesson.scenarioIds) {
      allScenarioIds.add(sid);
    }
  }

  const bundleScenarioIds = new Set(bundle.scenarios.map((s) => s.id));
  for (const sid of allScenarioIds) {
    if (!bundleScenarioIds.has(sid)) {
      errors.push(`Сценарий ${sid} указан в уроках, но отсутствует в пакете`);
    }
  }

  // Проверить карточки
  const allCardIds = new Set<string>();
  for (const scenario of bundle.scenarios) {
    if (scenario.cardSource.mode === 'criteria') {
      errors.push(
        `Сценарий «${scenario.title}» (${scenario.id}) использует criteria-режим. ` +
          `Экспорт criteria-сценариев не поддерживается.`,
      );
      continue;
    }

    if (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot') {
      const ids = scenario.cardSource.cardIds;
      if (ids) {
        for (const cid of ids) {
          allCardIds.add(cid);
        }
      }
    }
  }

  const bundleCardIds = new Set(bundle.cards.map((c) => c.id));
  for (const cid of allCardIds) {
    if (!bundleCardIds.has(cid)) {
      errors.push(`Карточка ${cid} указана в сценариях, но отсутствует в пакете`);
    }
  }

  // Проверить meta
  const bundleCardById = new Map(bundle.cards.map((c) => [c.id, c]));
  for (const cid of allCardIds) {
    const card = bundleCardById.get(cid);
    const effectiveMeta = card?.meta ?? bundle.cardIndexMeta[cid];
    if (!effectiveMeta) {
      errors.push(
        `Мета-информация для карточки ${cid} отсутствует (нет в card.meta и bundle.cardIndexMeta)`,
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

function validateCourseBundleV2(bundle: CourseBundle): CourseBundleValidation {
  const errors: string[] = [];

  if (!bundle.exportedAt) {
    errors.push('Отсутствует дата экспорта');
  }

  // Проверить программы
  const programIds = new Set<string>();
  for (const pb of bundle.programs) {
    programIds.add(pb.program.id);
    if (pb.order < 0) {
      errors.push(`Программа ${pb.program.id} имеет отрицательный order: ${pb.order}`);
    }

    // Проверить уроки
    const lessonIds = new Set<string>();
    for (const lb of pb.lessons) {
      lessonIds.add(lb.lesson.id);
      if (lb.order < 0) {
        errors.push(`Урок ${lb.lesson.id} имеет отрицательный order: ${lb.order}`);
      }

      // Проверить сценарии
      const scenarioIds = new Set<string>();
      for (const sb of lb.scenarios) {
        scenarioIds.add(sb.scenario.id);
        if (sb.order < 0) {
          errors.push(`Сценарий ${sb.scenario.id} имеет отрицательный order: ${sb.order}`);
        }

        // Проверить сценарий на criteria
        if (sb.scenario.cardSource.mode === 'criteria') {
          errors.push(
            `Сценарий «${sb.scenario.title}» (${sb.scenario.id}) использует criteria-режим. ` +
              `Экспорт criteria-сценариев не поддерживается.`,
          );
        }

        // Проверить карточки
        const cardIds = new Set<string>();
        for (const cb of sb.cards) {
          cardIds.add(cb.card.id);
          if (cb.order < 0) {
            errors.push(`Карточка ${cb.card.id} имеет отрицательный order: ${cb.order}`);
          }
          if (!cb.meta) {
            errors.push(`Мета-информация для карточки ${cb.card.id} отсутствует`);
          }
        }

        // Проверить замкнутость ссылок в сценарии
        if (sb.scenario.cardSource.mode === 'fixed' || sb.scenario.cardSource.mode === 'snapshot') {
          const ids = sb.scenario.cardSource.cardIds;
          if (ids) {
            for (const cid of ids) {
              if (!cardIds.has(cid)) {
                errors.push(`Карточка ${cid} указана в сценарии, но отсутствует в пакете`);
              }
            }
          }
        }
      }

      // Проверить замкнутость ссылок в уроке
      for (const sid of lb.lesson.scenarioIds) {
        if (!scenarioIds.has(sid)) {
          errors.push(`Сценарий ${sid} указан в уроке, но отсутствует в пакете`);
        }
      }
    }

    // Проверить замкнутость ссылок в программе
    for (const lessonId of pb.program.lessonIds ?? []) {
      if (!lessonIds.has(lessonId)) {
        errors.push(`Урок ${lessonId} указан в программе, но отсутствует в пакете`);
      }
    }
  }

  // Проверить что programIds курса совпадают с пакетами
  for (const programId of bundle.course.programIds) {
    if (!programIds.has(programId)) {
      errors.push(`Программа ${programId} указана в курсе, но отсутствует в пакете`);
    }
  }

  return { valid: errors.length === 0, errors };
}
