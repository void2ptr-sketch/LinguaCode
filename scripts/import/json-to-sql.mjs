#!/usr/bin/env node

/**
 * Конвертация JSON из public/data/ в SQL INSERT-скрипт (BIGINT/SERIAL).
 * Schema: app_data (backend Liquibase).
 *
 * Поддерживаемые источники:
 * - CourseBundle v4 (`formatVersion: 4`, ID-less nested tree);
 * - nested seed (`{ id, programs: [{ lessons: [{ scenarios: [{ cards }] }] }] }`);
 * - flat seed (`{ courses, lessons }` + отдельные `scenarios`/`cards`).
 *
 * ID из файла НЕ используются как PK: `stringToId()` выдаёт новые
 * последовательные BIGINT, а FK (`course_id`/`program_id`/`lesson_id`/
 * `scenario_id`) строятся по этому маппингу.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DATA_DIR = process.env.LINGUACODE_DATA_DIR
  ? path.resolve(process.env.LINGUACODE_DATA_DIR)
  : path.join(ROOT, 'public/data');

// ─── Language pair ID mapping из БД (Liquibase) ────────────────────────────

const LANGUAGE_PAIR_IDS = {
  'ru-en': 39, 'ru-zh': 40, 'ru-ja': 41, 'ru-ko': 42, 'ru-es': 43,
  'ru-perl': 44, 'ru-cplus': 45, 'ru-java': 46, 'ru-haskell': 47,
  'en-ru': 48, 'en-zh': 49, 'en-ja': 50, 'en-ko': 51, 'en-es': 52,
  'zh-ru': 53, 'zh-en': 54, 'zh-ja': 55, 'zh-ko': 56, 'zh-es': 57,
  'ja-ru': 58, 'ja-en': 59, 'ja-zh': 60, 'ja-ko': 61, 'ja-es': 62,
  'ko-ru': 63, 'ko-en': 64, 'ko-zh': 65, 'ko-ja': 66, 'ko-es': 67,
  'es-ru': 68, 'es-en': 69, 'es-zh': 70, 'es-ja': 71, 'es-ko': 72,
  'perl-ru': 73, 'cplus-ru': 74, 'java-ru': 75, 'haskell-ru': 76,
};

/** Нормализация кодов языков (cpp → cplus). */
const CODE_MAP = { cpp: 'cplus' };

// ─── ID mapping: string ID → sequential BIGINT ──────────────────────────────

const idCache = new Map();
let nextId = 1;

/** Выдаёт новый BIGINT для строкового ключа (идемпотентно). */
function stringToId(str) {
  const key = String(str);
  if (!idCache.has(key)) {
    idCache.set(key, nextId++);
  }
  return idCache.get(key);
}

const SYSTEM_USER_ID = 1;

// ─── Helpers ───────────────────────────────────────────────────────────────

function sqlBigInt(n) {
  if (n === null || n === undefined) return 'NULL';
  return String(n);
}

function sqlString(str) {
  if (str === null || str === undefined) return 'NULL';
  return `'${String(str).replace(/'/g, "''")}'`;
}

function sqlJson(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${JSON.stringify(value).replace(/'/g, "''")}'::jsonb`;
}

function getLanguagePairId(known, learning) {
  if (!known || !learning) return null;
  const k = CODE_MAP[known] ?? known;
  const l = CODE_MAP[learning] ?? learning;
  return LANGUAGE_PAIR_IDS[`${k}-${l}`] ?? null;
}

/** Нормализует языковую пару (`source/target` → `known/learning`). */
function normalizeLanguagePair(value) {
  if (!value || typeof value !== 'object') return null;
  return {
    known: value.known ?? value.source ?? null,
    learning: value.learning ?? value.target ?? null,
  };
}

// ─── Deterministic v4 seed IDs ─────────────────────────────────────────────

function idPart(value, fallback) {
  const normalized = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9._~-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : fallback;
}

function shortHash(value) {
  let hash = 2166136261;
  const str = String(value ?? '');
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function v4BaseKey(data) {
  const course = data.course ?? {};
  return idPart(
    course.slug || course.naturalKey || `bundle-${shortHash(data.exportedAt ?? '')}`,
    `bundle-${shortHash(data.exportedAt ?? '')}`,
  );
}

function v4RefId(base, ref) {
  return `${base}-${idPart(ref, 'node')}`;
}

function nodeRef(node, fallback) {
  return typeof node?.ref === 'string' && node.ref.length > 0 ? node.ref : fallback;
}

/** Санитизирует критерии v4. */
function sanitizeCriteria(value) {
  const source = value && typeof value === 'object' ? value : {};
  const result = {};
  for (const key of [
    'query',
    'knownLanguage',
    'learningLanguage',
    'difficulty',
    'kinds',
    'tags',
    'published',
  ]) {
    if (source[key] !== undefined) result[key] = source[key];
  }
  return result;
}

/** Строит `cardSource` из v4-определения и ID контекста. */
function buildV4CardSource(source, cardIds, context) {
  const mode = source?.mode;

  if (mode === 'criteria') {
    return {
      mode: 'criteria',
      criteria: { ...sanitizeCriteria(source.criteria), ...context },
      ...(source.limit !== undefined ? { limit: source.limit } : {}),
      ...(source.sort !== undefined ? { sort: source.sort } : {}),
      ...(source.seed !== undefined ? { seed: source.seed } : {}),
    };
  }

  if (mode === 'snapshot') {
    return {
      mode: 'snapshot',
      cardIds,
      criteria: { ...sanitizeCriteria(source.criteria), ...context },
      ...(source.limit !== undefined ? { limit: source.limit } : {}),
      frozenAt: source.frozenAt,
    };
  }

  return { mode: 'fixed', cardIds };
}

/** Строит seed-карточку из v4-узла (без ref/naturalKey/order). */
function buildV4Card(node, id, parents) {
  const { ref, naturalKey, placeholder, order, meta, ...rest } = node ?? {};
  const cardMeta = { ...(meta && typeof meta === 'object' ? meta : {}) };
  if (cardMeta.pinyin === undefined) cardMeta.pinyin = null;
  if (cardMeta.tones === undefined) cardMeta.tones = null;
  return { ...rest, id, ...parents, meta: cardMeta };
}

/**
 * Разворачивает v4 bundle в плоские сущности seed-формата.
 *
 * @remarks
 * `ref` — file-local; в ID превращается детерминированно
 * (`<course-slug>-<ref>`). ID из файла отсутствуют по контракту.
 */
function flattenV4Bundle(data) {
  const base = v4BaseKey(data);
  const refToId = new Map();

  const courseNode = data.course ?? {};
  const languagePair = normalizeLanguagePair(courseNode.languagePair);

  const course = {
    id: base,
    title: courseNode.title ?? '',
    description: courseNode.description ?? '',
    languagePair,
    published: courseNode.published ?? true,
    order: courseNode.order ?? 0,
    programIds: [],
  };

  const programs = [];
  const lessons = [];
  const scenarios = [];
  const cards = [];

  const programEntries = [];
  const lessonEntries = [];

  for (const [pi, programNode] of (courseNode.programs ?? []).entries()) {
    const programRef = nodeRef(programNode, `p${pi}`);
    const programId = v4RefId(base, programRef);
    refToId.set(programRef, programId);

    const program = {
      id: programId,
      title: programNode.title ?? '',
      description: programNode.description ?? '',
      courseId: base,
      order: pi,
      published: programNode.published ?? true,
      lessonIds: [],
      prerequisiteProgramIds: [],
    };
    programs.push(program);
    programEntries.push({ node: programNode, program });

    for (const [li, lessonNode] of (programNode.lessons ?? []).entries()) {
      const lessonRef = nodeRef(lessonNode, `${programRef}/l${li}`);
      const lessonId = v4RefId(base, lessonRef);
      refToId.set(lessonRef, lessonId);

      const lesson = {
        id: lessonId,
        title: lessonNode.title ?? '',
        description: lessonNode.description ?? '',
        programId,
        courseId: base,
        order: li,
        published: lessonNode.published ?? true,
        scenarioIds: [],
        prerequisiteLessonIds: [],
        languagePair,
      };
      lessons.push(lesson);
      lessonEntries.push({ node: lessonNode, lesson });
      program.lessonIds.push(lessonId);

      for (const [si, scenarioNode] of (lessonNode.scenarios ?? []).entries()) {
        const scenarioRef = nodeRef(scenarioNode, `${lessonRef}/s${si}`);
        const scenarioId = v4RefId(base, scenarioRef);
        refToId.set(scenarioRef, scenarioId);

        const cardIds = [];
        for (const [ci, cardNode] of (scenarioNode.cards ?? []).entries()) {
          const cardRef = nodeRef(cardNode, `${scenarioRef}/c${ci}`);
          const cardId = v4RefId(base, cardRef);
          refToId.set(cardRef, cardId);

          cards.push(
            buildV4Card(cardNode, cardId, {
              courseId: base,
              programId,
              lessonId,
              scenarioId,
            }),
          );
          cardIds.push(cardId);
        }

        const context = { courseId: base, programId, lessonId, scenarioId };
        scenarios.push({
          id: scenarioId,
          title: scenarioNode.title ?? '',
          description: scenarioNode.description ?? '',
          lessonId,
          programId,
          courseId: base,
          order: si,
          published: scenarioNode.published ?? true,
          languagePair,
          cardSource: buildV4CardSource(scenarioNode.cardSource, cardIds, context),
        });
        lesson.scenarioIds.push(scenarioId);
      }
    }
  }

  // Detached cards (card-root под criteria-сценарием).
  if (Array.isArray(data.detachedCards) && data.detachedCards.length > 0) {
    const scenarioEntry = [...(data.scope?.path ?? [])]
      .reverse()
      .find((entry) => entry?.kind === 'scenario');
    const scenarioRef = scenarioEntry?.ref;
    const scenarioId = scenarioRef ? refToId.get(scenarioRef) : undefined;
    const scenario = scenarios.find((item) => item.id === scenarioId);

    if (scenario) {
      for (const [di, cardNode] of data.detachedCards.entries()) {
        const cardRef = nodeRef(cardNode, `${scenarioRef}/d${di}`);
        const cardId = v4RefId(base, cardRef);
        refToId.set(cardRef, cardId);
        cards.push(
          buildV4Card(cardNode, cardId, {
            courseId: scenario.courseId,
            programId: scenario.programId,
            lessonId: scenario.lessonId,
            scenarioId: scenario.id,
          }),
        );
      }
    }
  }

  // Проход 2: prerequisites по ref.
  for (const { node, program } of programEntries) {
    program.prerequisiteProgramIds = (node.prerequisiteRefs ?? [])
      .map((ref) => refToId.get(ref))
      .filter(Boolean);
  }
  for (const { node, lesson } of lessonEntries) {
    lesson.prerequisiteLessonIds = (node.prerequisiteRefs ?? [])
      .map((ref) => refToId.get(ref))
      .filter(Boolean);
  }

  course.programIds = programs.map((program) => program.id);

  return { courses: [course], programs, lessons, scenarios, cards };
}

/** Разворачивает nested seed (v2/v4-import) в плоские сущности. */
function flattenNestedSeed(data) {
  const course = {
    id: data.id,
    title: data.title ?? '',
    description: data.description ?? '',
    languagePair: normalizeLanguagePair(data.languagePair),
    published: data.published ?? true,
    order: data.order ?? 0,
    programIds: [],
  };

  const programs = [];
  const lessons = [];
  const scenarios = [];
  const cards = [];

  for (const [pi, programNode] of (data.programs ?? []).entries()) {
    const programId = programNode.id ?? `${course.id}-program-${pi}`;
    const program = {
      id: programId,
      title: programNode.title ?? `${course.title} — Программа`,
      description: programNode.description ?? '',
      courseId: course.id,
      order: programNode.order ?? pi,
      published: programNode.published ?? true,
      lessonIds: [],
      prerequisiteProgramIds: programNode.prerequisiteProgramIds ?? [],
    };
    programs.push(program);
    course.programIds.push(programId);

    for (const [li, lessonNode] of (programNode.lessons ?? []).entries()) {
      const lessonId = lessonNode.id ?? `${programId}-lesson-${li}`;
      const lesson = {
        id: lessonId,
        title: lessonNode.title ?? '',
        description: lessonNode.description ?? '',
        programId,
        courseId: course.id,
        order: lessonNode.order ?? li,
        published: lessonNode.published ?? true,
        scenarioIds: [],
        prerequisiteLessonIds: lessonNode.prerequisiteLessonIds ?? [],
        languagePair: normalizeLanguagePair(lessonNode.languagePair) ?? course.languagePair,
      };
      lessons.push(lesson);
      program.lessonIds.push(lessonId);

      for (const [si, scenarioNode] of (lessonNode.scenarios ?? []).entries()) {
        const scenarioId = scenarioNode.id ?? `${lessonId}-scenario-${si}`;
        const scenarioCards = (scenarioNode.cards ?? []).map((cardNode, ci) => ({
          ...cardNode,
          id: cardNode.id ?? `${scenarioId}-card-${ci}`,
          courseId: course.id,
          programId,
          lessonId,
          scenarioId,
        }));
        cards.push(...scenarioCards);

        let cardSource = scenarioNode.cardSource;
        if (!cardSource || typeof cardSource !== 'object') {
          cardSource = { mode: 'fixed', cardIds: scenarioCards.map((card) => card.id) };
        }

        scenarios.push({
          id: scenarioId,
          title: scenarioNode.title ?? '',
          description: scenarioNode.description ?? '',
          lessonId,
          programId,
          courseId: course.id,
          order: scenarioNode.order ?? si,
          published: scenarioNode.published ?? true,
          languagePair: normalizeLanguagePair(scenarioNode.languagePair) ?? course.languagePair,
          cardSource,
        });
        lesson.scenarioIds.push(scenarioId);
      }
    }
  }

  return { courses: [course], programs, lessons, scenarios, cards };
}

/** Разворачивает v2 bundle (обёртки `{ program, lessons }`) в плоские сущности. */
function flattenV2Bundle(data) {
  const courseNode = data.course ?? {};
  const languagePair = normalizeLanguagePair(courseNode.languagePair);

  const course = {
    id: courseNode.id,
    title: courseNode.title ?? '',
    description: courseNode.description ?? '',
    languagePair,
    published: courseNode.published ?? true,
    order: courseNode.order ?? 0,
    programIds: [],
  };

  const programs = [];
  const lessons = [];
  const scenarios = [];
  const cards = [];

  for (const [pi, programBundle] of (data.programs ?? []).entries()) {
    const programNode = programBundle.program ?? {};
    const programId = programNode.id ?? `${course.id}-program-${pi}`;
    programs.push({
      id: programId,
      title: programNode.title ?? '',
      description: programNode.description ?? '',
      courseId: course.id,
      order: programBundle.order ?? pi,
      published: programNode.published ?? true,
      lessonIds: [],
      prerequisiteProgramIds: programNode.prerequisiteProgramIds ?? [],
    });
    course.programIds.push(programId);

    for (const [li, lessonBundle] of (programBundle.lessons ?? []).entries()) {
      const lessonNode = lessonBundle.lesson ?? {};
      const lessonId = lessonNode.id ?? `${programId}-lesson-${li}`;
      lessons.push({
        id: lessonId,
        title: lessonNode.title ?? '',
        description: lessonNode.description ?? '',
        programId,
        courseId: course.id,
        order: lessonBundle.order ?? li,
        published: lessonNode.published ?? true,
        scenarioIds: [],
        prerequisiteLessonIds: lessonNode.prerequisiteLessonIds ?? [],
        languagePair: normalizeLanguagePair(lessonNode.languagePair) ?? languagePair,
      });

      for (const [si, scenarioBundle] of (lessonBundle.scenarios ?? []).entries()) {
        const scenarioNode = scenarioBundle.scenario ?? {};
        const scenarioId = scenarioNode.id ?? `${lessonId}-scenario-${si}`;
        const scenarioCards = (scenarioBundle.cards ?? []).map((cardBundle, ci) => ({
          ...(cardBundle.card ?? {}),
          meta: { ...(cardBundle.card?.meta ?? {}), ...(cardBundle.meta ?? {}) },
          id: cardBundle.card?.id ?? `${scenarioId}-card-${ci}`,
          courseId: course.id,
          programId,
          lessonId,
          scenarioId,
        }));
        cards.push(...scenarioCards);

        let cardSource = scenarioNode.cardSource;
        if (!cardSource || typeof cardSource !== 'object') {
          cardSource = { mode: 'fixed', cardIds: scenarioCards.map((card) => card.id) };
        }

        scenarios.push({
          id: scenarioId,
          title: scenarioNode.title ?? '',
          description: scenarioNode.description ?? '',
          lessonId,
          programId,
          courseId: course.id,
          order: scenarioBundle.order ?? si,
          published: scenarioNode.published ?? true,
          languagePair: normalizeLanguagePair(scenarioNode.languagePair) ?? languagePair,
          cardSource,
        });
      }
    }
  }

  return { courses: [course], programs, lessons, scenarios, cards };
}

/** Разворачивает flat seed (`{ courses, lessons }`) в плоские сущности. */
function flattenFlatSeed(data) {
  const courseList = Array.isArray(data.courses) ? data.courses : [];
  const lessonList = Array.isArray(data.lessons)
    ? data.lessons
    : Array.isArray(data.course?.lessons)
      ? data.course.lessons
      : [];

  const courses = [];
  const programs = [];
  const lessons = [];

  for (const courseNode of courseList) {
    const courseId = courseNode.id;
    const course = {
      ...courseNode,
      id: courseId,
      languagePair: normalizeLanguagePair(courseNode.languagePair),
      programIds: [],
    };
    courses.push(course);

    const programIds =
      Array.isArray(courseNode.programIds) && courseNode.programIds.length > 0
        ? courseNode.programIds
        : [`${courseId}-program`];

    for (const [index, programId] of programIds.entries()) {
      programs.push({
        id: programId,
        title: `${course.title ?? courseId} — Программа`,
        description: 'Автоматически созданная программа',
        courseId,
        order: index,
        published: true,
        lessonIds: [],
        prerequisiteProgramIds: [],
      });
      course.programIds.push(programId);
    }

    for (const [index, lessonNode] of lessonList.entries()) {
      if (lessonNode.courseId && lessonNode.courseId !== courseId) continue;
      const programId =
        lessonNode.programId ?? course.programIds[0] ?? `${courseId}-program`;
      lessons.push({
        ...lessonNode,
        id: lessonNode.id,
        courseId,
        programId,
        order: lessonNode.order ?? index,
        languagePair: normalizeLanguagePair(lessonNode.languagePair) ?? course.languagePair,
      });
    }
  }

  return { courses, programs, lessons, scenarios: [], cards: [] };
}

/** Определяет формат course-файла и разворачивает его. */
function parseCourseFile(data) {
  if (data?.formatVersion === 4) {
    return flattenV4Bundle(data);
  }
  if (data?.formatVersion === 2 && Array.isArray(data?.programs) && data.programs[0]?.program) {
    return flattenV2Bundle(data);
  }
  if (Array.isArray(data?.courses)) {
    return flattenFlatSeed(data);
  }
  if (data?.id && Array.isArray(data?.programs)) {
    return flattenNestedSeed(data);
  }
  return { courses: [], programs: [], lessons: [], scenarios: [], cards: [] };
}

// ─── Сбор всех сущностей ───────────────────────────────────────────────────

async function readJson(relativePath) {
  const clean = relativePath.replace(/^\//, '');
  return JSON.parse(await fs.readFile(path.join(DATA_DIR, clean), 'utf-8'));
}

async function collectEntities(manifest) {
  const entities = {
    courses: [],
    programs: [],
    lessons: [],
    scenarios: [],
    cards: [],
  };
  const seen = new Set();

  const add = (kind, entity) => {
    if (!entity || entity.id === undefined || entity.id === null) return;
    const key = `${kind}:${entity.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    entities[kind].push(entity);
  };

  for (const file of manifest.courseFiles ?? []) {
    let data;
    try {
      data = await readJson(file);
    } catch {
      continue;
    }
    const parsed = parseCourseFile(data);
    parsed.courses.forEach((item) => add('courses', item));
    parsed.programs.forEach((item) => add('programs', item));
    parsed.lessons.forEach((item) => add('lessons', item));
    parsed.scenarios.forEach((item) => add('scenarios', item));
    parsed.cards.forEach((item) => add('cards', item));
  }

  for (const file of manifest.scenarioFiles ?? []) {
    let data;
    try {
      data = await readJson(file);
    } catch {
      continue;
    }
    for (const scenario of data.scenarios ?? []) add('scenarios', scenario);
  }

  for (const file of manifest.cardFiles ?? []) {
    let data;
    try {
      data = await readJson(file);
    } catch {
      continue;
    }
    for (const card of data.cards ?? []) add('cards', card);
  }

  return entities;
}

// ─── Трансформация в SQL-значения ──────────────────────────────────────────

const CARD_SYSTEM_FIELDS = new Set([
  'id',
  'kind',
  'title',
  'meta',
  'courseId',
  'programId',
  'lessonId',
  'scenarioId',
  'ref',
  'naturalKey',
  'placeholder',
  'order',
]);

const DIFFICULTY_MAP = {
  beginner: 'BEGINNER',
  intermediate: 'INTERMEDIATE',
  advanced: 'ADVANCED',
};

/** Приводит `cardSource` к БД-виду (cardIds и criteria ID → BIGINT). */
function mapCardSource(source) {
  if (!source || typeof source !== 'object') return null;
  const mapped = { ...source };

  if (Array.isArray(mapped.cardIds)) {
    mapped.cardIds = mapped.cardIds.map((id) => stringToId(String(id)));
  }

  if (mapped.criteria && typeof mapped.criteria === 'object') {
    const criteria = { ...mapped.criteria };
    for (const key of ['courseId', 'programId', 'lessonId', 'scenarioId']) {
      if (criteria[key] !== undefined && criteria[key] !== null) {
        criteria[key] = stringToId(String(criteria[key]));
      }
    }
    mapped.criteria = criteria;
  }

  return mapped;
}

function transformCard(card) {
  const id = stringToId(card.id);
  const meta = card.meta && typeof card.meta === 'object' ? card.meta : {};

  const dataObj = {};
  for (const [key, value] of Object.entries(card)) {
    if (!CARD_SYSTEM_FIELDS.has(key)) dataObj[key] = value;
  }

  const kind = String(card.kind ?? 'select').toUpperCase().replace(/-/g, '_');
  const difficulty = DIFFICULTY_MAP[meta.difficulty] ?? null;

  return {
    id,
    kind,
    title: card.title ?? '',
    dataJson: JSON.stringify(dataObj),
    tags: JSON.stringify(meta.tags ?? []),
    difficulty,
    languagePairId: getLanguagePairId(meta.knownLanguage, meta.learningLanguage),
    courseId: card.courseId ? stringToId(card.courseId) : null,
    programId: card.programId ? stringToId(card.programId) : null,
    lessonId: card.lessonId ? stringToId(card.lessonId) : null,
    scenarioId: card.scenarioId ? stringToId(card.scenarioId) : null,
  };
}

function transformScenario(scenario) {
  return {
    id: stringToId(scenario.id),
    title: scenario.title ?? '',
    description: scenario.description ?? '',
    cardSource: mapCardSource(scenario.cardSource),
    published: scenario.published ?? true,
    languagePairId: getLanguagePairId(
      scenario.languagePair?.known,
      scenario.languagePair?.learning,
    ),
    courseId: scenario.courseId ? stringToId(scenario.courseId) : null,
    programId: scenario.programId ? stringToId(scenario.programId) : null,
    lessonId: scenario.lessonId ? stringToId(scenario.lessonId) : null,
  };
}

function transformCourse(course) {
  return {
    id: stringToId(course.id),
    title: course.title ?? '',
    description: course.description ?? '',
    published: course.published ?? true,
    languagePairId: getLanguagePairId(
      course.languagePair?.known,
      course.languagePair?.learning,
    ),
  };
}

function transformProgram(program) {
  return {
    id: stringToId(program.id),
    title: program.title ?? '',
    description: program.description ?? '',
    courseId: stringToId(program.courseId),
    order: program.order ?? 0,
    published: program.published ?? true,
  };
}

function transformLesson(lesson) {
  const prereqIds = Array.isArray(lesson.prerequisiteLessonIds)
    ? lesson.prerequisiteLessonIds
    : lesson.prerequisiteLessonIds
      ? [lesson.prerequisiteLessonIds]
      : [];
  return {
    id: stringToId(lesson.id),
    programId: stringToId(lesson.programId),
    courseId: stringToId(lesson.courseId),
    title: lesson.title ?? '',
    description: lesson.description ?? '',
    prerequisiteLessonIds: JSON.stringify(prereqIds.map((id) => stringToId(id))),
    order: lesson.order ?? 0,
    languagePairId: getLanguagePairId(
      lesson.languagePair?.known,
      lesson.languagePair?.learning,
    ),
  };
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function main() {
  console.log('-- LinguaCode: Data Import (app_data schema)');
  console.log('-- Generated: ' + new Date().toISOString());
  console.log('');

  const manifest = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'content-manifest.json'), 'utf-8'));
  const entities = await collectEntities(manifest);

  // Pre-scan: parent-first, чтобы FK и prerequisites были разрешены.
  for (const course of entities.courses) stringToId(course.id);
  for (const program of entities.programs) stringToId(program.id);
  for (const lesson of entities.lessons) stringToId(lesson.id);
  for (const scenario of entities.scenarios) stringToId(scenario.id);
  for (const card of entities.cards) stringToId(card.id);

  // 1. System user
  console.log('-- ── 1. SYSTEM USER ──');
  console.log(`INSERT INTO app_data.users (id, display_name, email, password_hash, preferences, created_at, updated_at)
VALUES (${SYSTEM_USER_ID}, 'System', 'system@linguacode.local',
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '{}'::jsonb, NOW(), NOW())
ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash;
`);

  // 2. Clear
  console.log('-- ── 2. CLEAR EXISTING DATA ──');
  console.log('TRUNCATE app_data.cards, app_data.scenarios, app_data.lessons, app_data.programs, app_data.courses RESTART IDENTITY CASCADE;');
  console.log('');

  // 3. Courses
  console.log('-- ── 3. IMPORT COURSES ──');
  for (const course of entities.courses) {
    const t = transformCourse(course);
    console.log(`INSERT INTO app_data.courses (id, title, course_description, author_id, language_pair_id, published, created_at, updated_at)
VALUES (${t.id}, ${sqlString(t.title)}, ${sqlString(t.description)}, ${SYSTEM_USER_ID},
  ${t.languagePairId ? sqlBigInt(t.languagePairId) : 'NULL'}, ${t.published}, NOW(), NOW());`);
  }
  console.log('');

  // 4. Programs
  console.log('-- ── 4. IMPORT PROGRAMS ──');
  for (const program of entities.programs) {
    const t = transformProgram(program);
    console.log(`INSERT INTO app_data.programs (id, title, course_id, author_id, published, program_description, program_order, created_at, updated_at)
VALUES (${t.id}, ${sqlString(t.title)}, ${t.courseId}, ${SYSTEM_USER_ID}, ${t.published},
  ${sqlString(t.description)}, ${t.order}, NOW(), NOW());`);
  }
  console.log('');

  // 5. Lessons
  console.log('-- ── 5. IMPORT LESSONS ──');
  for (const lesson of entities.lessons) {
    const t = transformLesson(lesson);
    console.log(`INSERT INTO app_data.lessons (id, program_id, title, lesson_description, prerequisite_lesson_ids, lesson_order, language_pair_id, course_id, created_at, updated_at)
VALUES (${t.id}, ${t.programId}, ${sqlString(t.title)}, ${sqlString(t.description)},
  '${t.prerequisiteLessonIds.replace(/'/g, "''")}'::jsonb, ${t.order},
  ${t.languagePairId ? sqlBigInt(t.languagePairId) : 'NULL'}, ${t.courseId}, NOW(), NOW());`);
  }
  console.log('');

  // 6. Scenarios
  console.log('-- ── 6. IMPORT SCENARIOS ──');
  for (const scenario of entities.scenarios) {
    const t = transformScenario(scenario);
    console.log(`INSERT INTO app_data.scenarios (id, title, scenario_description, author_id, card_source, published, language_pair_id, course_id, program_id, lesson_id, created_at, updated_at)
VALUES (${t.id}, ${sqlString(t.title)}, ${sqlString(t.description)}, ${SYSTEM_USER_ID},
  ${sqlJson(t.cardSource)}, ${t.published},
  ${t.languagePairId ? sqlBigInt(t.languagePairId) : 'NULL'},
  ${t.courseId ? sqlBigInt(t.courseId) : 'NULL'}, ${t.programId ? sqlBigInt(t.programId) : 'NULL'},
  ${t.lessonId ? sqlBigInt(t.lessonId) : 'NULL'}, NOW(), NOW());`);
  }
  console.log('');

  // 7. Cards
  console.log('-- ── 7. IMPORT CARDS ──');
  for (const card of entities.cards) {
    const t = transformCard(card);
    console.log(`INSERT INTO app_data.cards (id, kind, title, data_json, tags, difficulty, language_pair_id, course_id, program_id, lesson_id, scenario_id, created_at, updated_at)
VALUES (${t.id}, ${sqlString(t.kind)}, ${sqlString(t.title)},
  ${sqlJson(t.dataJson ? JSON.parse(t.dataJson) : {})}, ${sqlJson(JSON.parse(t.tags))},
  ${t.difficulty ? sqlString(t.difficulty) : 'NULL'},
  ${t.languagePairId ? sqlBigInt(t.languagePairId) : 'NULL'},
  ${t.courseId ? sqlBigInt(t.courseId) : 'NULL'}, ${t.programId ? sqlBigInt(t.programId) : 'NULL'},
  ${t.lessonId ? sqlBigInt(t.lessonId) : 'NULL'}, ${t.scenarioId ? sqlBigInt(t.scenarioId) : 'NULL'},
  NOW(), NOW());`);
  }
  console.log('');

  console.log('-- Import complete');
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
