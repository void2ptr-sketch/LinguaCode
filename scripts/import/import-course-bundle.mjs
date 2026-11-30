/**
 * import-course-bundle.mjs
 *
 * Импортирует CourseBundle v1/v2/v4 (JSON) в seed-файлы репозитория.
 *
 * Использование:
 *   node scripts/import-course-bundle.mjs --bundle ./path/to/course.linguacode-course.json --slug my-course
 *
 * Опции:
 *   --bundle   Путь к CourseBundle JSON (обязательно)
 *   --slug     Уникальный идентификатор для имен файлов (обязательно)
 *   --replace  Перезаписать существующие файлы seed, если курс с таким id уже есть
 *
 * Поддерживаемые форматы:
 *   v1 — flat format (courses[], lessons[], scenarios[], cards[])
 *   v2 — nested format с обёртками (course, programs[{ program, lessons[{ lesson, scenarios[{ scenario, cards }] }] }])
 *   v4 — ID-less nested format (course.programs[].lessons[].scenarios[].cards[]),
 *        seed-ID генерируются детерминированно из slug/naturalKey + ref.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..', '..');
// Позволяет тестам писать seed во временную директорию.
const dataDir = process.env.LINGUACODE_DATA_DIR
  ? resolve(process.env.LINGUACODE_DATA_DIR)
  : join(root, 'public/data');

/** Грамматика file-local ref из контракта v4. */
const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._~-]*(\/[A-Za-z0-9][A-Za-z0-9._~-]*)*$/;
/** Запрещённые ID-подобные ключи. */
const ID_FIELD_RE = /^id$|Id$/;

// ─── Парсинг аргументов ───────────────────────────────────────────────────────

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { bundle: '', slug: '', replace: false };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--bundle' && args[i + 1]) {
      opts.bundle = args[++i];
    } else if (args[i] === '--slug' && args[i + 1]) {
      opts.slug = args[++i];
    } else if (args[i] === '--replace') {
      opts.replace = true;
    }
  }

  return opts;
}

// ─── Детерминированные seed-ID для v4 ────────────────────────────────────────

/** Приводит произвольную строку к безопасной части ID. */
function idPart(value, fallback) {
  const normalized = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9._~-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : fallback;
}

/** Короткий стабильный хэш (FNV-1a) для fallback-ключей. */
function shortHash(value) {
  let hash = 2166136261;
  const str = String(value ?? '');
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Базовый ключ курса для v4.
 *
 * @remarks
 * Приоритет: `course.slug` → `course.naturalKey` → `--slug` → хэш `exportedAt`.
 * ID из файла не используется.
 */
function v4CourseBase(data, opts = {}) {
  const course = data.course ?? {};
  const candidate =
    course.slug ||
    course.naturalKey ||
    opts.slug ||
    `bundle-${shortHash(data.exportedAt ?? '')}`;
  return idPart(candidate, `bundle-${shortHash(data.exportedAt ?? '')}`);
}

/** Детерминированный seed-ID узла: `<base>-<ref с '/' → '-'>`. */
function v4RefId(base, ref) {
  return `${base}-${idPart(ref, 'node')}`;
}

/** Возвращает ref узла или fallback, вычисленный из позиции. */
function nodeRef(node, fallback) {
  return typeof node?.ref === 'string' && node.ref.length > 0 ? node.ref : fallback;
}

/**
 * Собирает все ref v4-дерева (включая `detachedCards`).
 *
 * @returns {{ list: { ref: string, path: string, node: object }[], map: Map<string, object> }}
 */
function collectV4Refs(data) {
  const list = [];
  const map = new Map();

  const add = (node, fallback, path) => {
    const ref = nodeRef(node, fallback);
    list.push({ ref, path, node });
    if (!map.has(ref)) map.set(ref, node);
    return ref;
  };

  const course = data.course ?? {};
  const courseRef = add(course, 'c0', 'course');

  for (const [pi, program] of (course.programs ?? []).entries()) {
    const programRef = add(program, `p${pi}`, `course.programs[${pi}]`);

    for (const [li, lesson] of (program.lessons ?? []).entries()) {
      const lessonRef = add(
        lesson,
        `${programRef}/l${li}`,
        `course.programs[${pi}].lessons[${li}]`,
      );

      for (const [si, scenario] of (lesson.scenarios ?? []).entries()) {
        const scenarioRef = add(
          scenario,
          `${lessonRef}/s${si}`,
          `course.programs[${pi}].lessons[${li}].scenarios[${si}]`,
        );

        for (const [ci, card] of (scenario.cards ?? []).entries()) {
          add(
            card,
            `${scenarioRef}/c${ci}`,
            `course.programs[${pi}].lessons[${li}].scenarios[${si}].cards[${ci}]`,
          );
        }
      }
    }
  }

  const scenarioEntry = [...(data.scope?.path ?? [])]
    .reverse()
    .find((entry) => entry?.kind === 'scenario');
  const detachedBase = scenarioEntry?.ref ?? data.scope?.ref ?? courseRef;
  for (const [di, card] of (data.detachedCards ?? []).entries()) {
    add(card, `${detachedBase}/d${di}`, `detachedCards[${di}]`);
  }

  return { list, map };
}

/** Собирает детерминированные seed-ID v4 (для проверки коллизий). */
function collectV4SeedIds(data, opts = {}) {
  const base = v4CourseBase(data, opts);
  const ids = {
    courses: new Set([base]),
    lessons: new Set(),
    scenarios: new Set(),
    cards: new Set(),
  };

  const { list } = collectV4Refs(data);
  for (const entry of list) {
    if (entry.path === 'course') continue;
    if (entry.path.startsWith('detachedCards')) {
      ids.cards.add(v4RefId(base, entry.ref));
    } else if (entry.path.includes('.lessons[') && !entry.path.includes('.scenarios[')) {
      ids.lessons.add(v4RefId(base, entry.ref));
    } else if (entry.path.includes('.scenarios[') && !entry.path.includes('.cards[')) {
      ids.scenarios.add(v4RefId(base, entry.ref));
    } else if (entry.path.includes('.cards[')) {
      ids.cards.add(v4RefId(base, entry.ref));
    }
  }

  return ids;
}

// ─── Валидация CourseBundle ───────────────────────────────────────────────────

function validateBundle(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Файл не содержит JSON-объект'], warnings: [] };
  }

  const version = data.formatVersion;

  if (version === 4) {
    return validateV4Bundle(data);
  }

  if (version !== 1 && version !== 2) {
    return {
      valid: false,
      errors: [`Неподдерживаемая версия формата: ${version}. Ожидается: 1, 2 или 4`],
      warnings: [],
    };
  }

  const errors = [];
  const warnings = [];

  if (version === 2) {
    // v2 validation
    if (!data.exportedAt) {
      errors.push('Отсутствует дата экспорта (exportedAt)');
    }

    if (!data.course || typeof data.course !== 'object') {
      errors.push('Отсутствует course');
    } else {
      const course = data.course;
      if (typeof course.id !== 'string') errors.push('course.id должен быть строкой');
      if (typeof course.title !== 'string') errors.push('course.title должен быть строкой');
      if (!Array.isArray(course.programIds)) errors.push('course.programIds должен быть массивом');
    }

    if (!data.programs || !Array.isArray(data.programs)) {
      errors.push('Отсутствует programs');
    } else {
      for (let i = 0; i < data.programs.length; i++) {
        const pb = data.programs[i];
        if (!pb.program || typeof pb.program.id !== 'string') {
          errors.push(`programs[${i}].program.id должен быть строкой`);
        }
        if (typeof pb.order !== 'number') {
          errors.push(`programs[${i}].order должен быть числом`);
        }
        if (!Array.isArray(pb.lessons)) {
          errors.push(`programs[${i}].lessons должен быть массивом`);
        } else {
          for (let j = 0; j < pb.lessons.length; j++) {
            const lb = pb.lessons[j];
            if (!lb.lesson || typeof lb.lesson.id !== 'string') {
              errors.push(`programs[${i}].lessons[${j}].lesson.id должен быть строкой`);
            }
            if (typeof lb.order !== 'number') {
              errors.push(`programs[${i}].lessons[${j}].order должен быть числом`);
            }
            if (!Array.isArray(lb.scenarios)) {
              errors.push(`programs[${i}].lessons[${j}].scenarios должен быть массивом`);
            } else {
              for (let k = 0; k < lb.scenarios.length; k++) {
                const sb = lb.scenarios[k];
                if (!sb.scenario || typeof sb.scenario.id !== 'string') {
                  errors.push(
                    `programs[${i}].lessons[${j}].scenarios[${k}].scenario.id должен быть строкой`,
                  );
                }
                if (!Array.isArray(sb.cards)) {
                  errors.push(
                    `programs[${i}].lessons[${j}].scenarios[${k}].cards должен быть массивом`,
                  );
                }
              }
            }
          }
        }
      }
    }
  } else {
    // v1 validation
    if (!data.course || !data.course.courses || !Array.isArray(data.course.courses)) {
      errors.push('Отсутствует course.courses');
    }

    if (!data.course.lessons || !Array.isArray(data.course.lessons)) {
      errors.push('Отсутствует course.lessons');
    }

    if (!Array.isArray(data.scenarios)) {
      errors.push('Отсутствует scenarios');
    }

    if (!Array.isArray(data.cards)) {
      errors.push('Отсутствует cards');
    }

    if (data.course?.courses?.length !== 1) {
      errors.push(
        `Пакет должен содержать ровно 1 курс, найдено: ${data.course?.courses?.length ?? 0}`,
      );
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/** Рекурсивно ищет ID-подобные ключи (контракт v4). */
function collectIdFields(value, path, errors) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectIdFields(item, `${path}[${index}]`, errors));
    return;
  }
  if (!value || typeof value !== 'object') return;

  for (const [key, child] of Object.entries(value)) {
    const childPath = path.length > 0 ? `${path}.${key}` : key;
    if (ID_FIELD_RE.test(key)) {
      errors.push(`V4_ID_FIELD: ${childPath}`);
      continue;
    }
    collectIdFields(child, childPath, errors);
  }
}

/** Валидирует ID-less CourseBundle v4. */
function validateV4Bundle(data) {
  const errors = [];
  const warnings = [];

  if (!data.exportedAt) {
    errors.push('Отсутствует дата экспорта (exportedAt)');
  }

  if (!data.course || typeof data.course !== 'object') {
    errors.push('Отсутствует course');
    return { valid: false, errors, warnings };
  }

  if (!data.scope || typeof data.scope !== 'object') {
    errors.push('Отсутствует scope');
  }
  if (!data.root || typeof data.root !== 'object') {
    errors.push('Отсутствует root');
  }

  collectIdFields(data, '', errors);

  const { list, map } = collectV4Refs(data);

  for (const entry of list) {
    if (!REF_RE.test(entry.ref) || entry.ref.length > 256) {
      errors.push(`V4_INVALID_REF: ${entry.path} → «${entry.ref}»`);
    }
  }

  const seenRefs = new Map();
  for (const entry of list) {
    if (seenRefs.has(entry.ref)) {
      errors.push(
        `V4_DUPLICATE_REF: «${entry.ref}» (${seenRefs.get(entry.ref)} и ${entry.path})`,
      );
    } else {
      seenRefs.set(entry.ref, entry.path);
    }
  }

  const externalPrereqs = new Set(
    (data.externalReferences ?? [])
      .filter(
        (ref) =>
          ref?.relation === 'prerequisiteProgram' || ref?.relation === 'prerequisiteLesson',
      )
      .map((ref) => `${ref.relation}:${ref.fromRef}`),
  );

  const checkPrerequisites = (nodes, relation, pathPrefix) => {
    nodes.forEach((node, index) => {
      const refs = Array.isArray(node?.prerequisiteRefs) ? node.prerequisiteRefs : [];
      const nodeRefValue = nodeRef(node, `${pathPrefix}/${index}`);
      for (const prerequisiteRef of refs) {
        if (map.has(prerequisiteRef)) continue;
        if (externalPrereqs.has(`${relation}:${nodeRefValue}`)) continue;
        errors.push(
          `V4_DANGLING_REF: «${prerequisiteRef}» из ${pathPrefix}[${index}] (${nodeRefValue})`,
        );
      }
    });
  };

  for (const [pi, program] of (data.course.programs ?? []).entries()) {
    checkPrerequisites([program], 'prerequisiteProgram', `course.programs`);
    for (const [li, lesson] of (program.lessons ?? []).entries()) {
      checkPrerequisites(
        [lesson],
        'prerequisiteLesson',
        `course.programs[${pi}].lessons`,
      );

      for (const [si, scenario] of (lesson.scenarios ?? []).entries()) {
        const source = scenario?.cardSource;
        const scenarioPath = `course.programs[${pi}].lessons[${li}].scenarios[${si}]`;
        if (!source || typeof source !== 'object') {
          errors.push(`V4_INVALID_CRITERIA: ${scenarioPath} — отсутствует cardSource`);
          continue;
        }
        if (source.mode === 'snapshot' && !source.frozenAt) {
          errors.push(`V4_INVALID_SNAPSHOT: ${scenarioPath} — snapshot без frozenAt`);
        }
        if (source.mode === 'criteria' && source.resolvable !== false) {
          errors.push(`V4_INVALID_CRITERIA: ${scenarioPath} — criteria.resolvable !== false`);
        }
        if (!['fixed', 'snapshot', 'criteria'].includes(source.mode)) {
          errors.push(`V4_INVALID_CRITERIA: ${scenarioPath} — неизвестный mode «${source.mode}»`);
        }
      }
    }
  }

  if (data.scope && data.root) {
    if (data.scope.kind !== data.root.kind || data.scope.ref !== data.root.ref) {
      errors.push(
        `V4_SCOPE_MISMATCH: scope ${data.scope.kind}:${data.scope.ref} ≠ root ${data.root.kind}:${data.root.ref}`,
      );
    }
    const path = data.scope.path;
    if (!Array.isArray(path) || path.length === 0) {
      errors.push('V4_SCOPE_MISMATCH: scope.path должен быть непустым массивом');
    } else {
      const last = path[path.length - 1];
      if (last.kind !== data.root.kind || last.ref !== data.root.ref) {
        errors.push('V4_SCOPE_MISMATCH: последний элемент scope.path не совпадает с root');
      }
      const ancestors = Array.isArray(data.scope.ancestors) ? data.scope.ancestors : [];
      const expectedAncestors = path.slice(0, -1);
      if (JSON.stringify(ancestors) !== JSON.stringify(expectedAncestors)) {
        errors.push('V4_SCOPE_MISMATCH: scope.ancestors !== scope.path.slice(0, -1)');
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

// ─── Проверка коллизий id ─────────────────────────────────────────────────────

function checkCollisions(data, existingIds, opts = {}) {
  const collisions = [];

  if (data.formatVersion === 4) {
    const ids = collectV4SeedIds(data, opts);
    for (const id of ids.courses) {
      if (existingIds.courses.has(id)) {
        collisions.push(`Курс с id «${id}» уже существует в seed`);
      }
    }
    for (const id of ids.lessons) {
      if (existingIds.lessons.has(id)) {
        collisions.push(`Урок с id «${id}» уже существует в seed`);
      }
    }
    for (const id of ids.scenarios) {
      if (existingIds.scenarios.has(id)) {
        collisions.push(`Сценарий с id «${id}» уже существует в seed`);
      }
    }
    for (const id of ids.cards) {
      if (existingIds.cards.has(id)) {
        collisions.push(`Карточка с id «${id}» уже существует в seed`);
      }
    }
    return collisions;
  }

  if (data.formatVersion === 2) {
    // v2: extract IDs from nested structure
    const courseIds = [data.course.id];
    const lessonIds = [];
    const scenarioIds = [];
    const cardIds = [];

    for (const pb of data.programs) {
      for (const lb of pb.lessons) {
        lessonIds.push(lb.lesson.id);
        for (const sb of lb.scenarios) {
          scenarioIds.push(sb.scenario.id);
          for (const cb of sb.cards) {
            cardIds.push(cb.card.id);
          }
        }
      }
    }

    for (const id of courseIds) {
      if (existingIds.courses.has(id)) {
        collisions.push(`Курс с id «${id}» уже существует в seed`);
      }
    }

    for (const id of lessonIds) {
      if (existingIds.lessons.has(id)) {
        collisions.push(`Урок с id «${id}» уже существует в seed`);
      }
    }

    for (const id of scenarioIds) {
      if (existingIds.scenarios.has(id)) {
        collisions.push(`Сценарий с id «${id}» уже существует в seed`);
      }
    }

    for (const id of cardIds) {
      if (existingIds.cards.has(id)) {
        collisions.push(`Карточка с id «${id}» уже существует в seed`);
      }
    }
  } else {
    // v1: flat structure
    const courseIds = data.course.courses.map((c) => c.id);
    const lessonIds = data.course.lessons.map((l) => l.id);
    const scenarioIds = data.scenarios.map((s) => s.id);
    const cardIds = data.cards.map((c) => c.id);

    for (const id of courseIds) {
      if (existingIds.courses.has(id)) {
        collisions.push(`Курс с id «${id}» уже существует в seed`);
      }
    }

    for (const id of lessonIds) {
      if (existingIds.lessons.has(id)) {
        collisions.push(`Урок с id «${id}» уже существует в seed`);
      }
    }

    for (const id of scenarioIds) {
      if (existingIds.scenarios.has(id)) {
        collisions.push(`Сценарий с id «${id}» уже существует в seed`);
      }
    }

    for (const id of cardIds) {
      if (existingIds.cards.has(id)) {
        collisions.push(`Карточка с id «${id}» уже существует в seed`);
      }
    }
  }

  return collisions;
}

// ─── Загрузка существующего seed ──────────────────────────────────────────────

function loadExistingIds() {
  const ids = { courses: new Set(), lessons: new Set(), scenarios: new Set(), cards: new Set() };

  try {
    const manifest = JSON.parse(readFileSync(join(dataDir, 'content-manifest.json'), 'utf8'));

    for (const file of manifest.courseFiles) {
      try {
        const fixture = JSON.parse(readFileSync(join(dataDir, file.replace(/^\/$/, '')), 'utf8'));

        // v1 flat format: { courses: [...], lessons: [...] }
        for (const course of fixture.courses ?? []) ids.courses.add(course.id);
        for (const lesson of fixture.lessons ?? []) ids.lessons.add(lesson.id);

        // v2/v4 nested seed format: { id, programs: [{ lessons: [{ scenarios: [{ cards }] }] }] }
        if (fixture.programs && Array.isArray(fixture.programs)) {
          ids.courses.add(fixture.id);
          for (const program of fixture.programs) {
            for (const lesson of program.lessons ?? []) {
              ids.lessons.add(lesson.id);
              for (const scenario of lesson.scenarios ?? []) {
                ids.scenarios.add(scenario.id);
                for (const card of scenario.cards ?? []) {
                  ids.cards.add(card.id);
                }
              }
            }
          }
        }
      } catch {
        /* файл может отсутствовать */
      }
    }

    for (const file of manifest.scenarioFiles) {
      try {
        const fixture = JSON.parse(readFileSync(join(dataDir, file.replace(/^\/$/, '')), 'utf8'));
        for (const scenario of fixture.scenarios ?? []) ids.scenarios.add(scenario.id);
      } catch {
        /* файл может отсутствовать */
      }
    }

    for (const file of manifest.cardFiles) {
      try {
        const fixture = JSON.parse(readFileSync(join(dataDir, file.replace(/^\/$/, '')), 'utf8'));
        for (const card of fixture.cards ?? []) ids.cards.add(card.id);
      } catch {
        /* файл может отсутствовать */
      }
    }
  } catch {
    // manifest может отсутствовать при первом запуске
  }

  return ids;
}

// ─── Нормализация для seed ────────────────────────────────────────────────────

function normalizeForSeed(data, opts = {}) {
  if (data.formatVersion === 4) {
    return normalizeV4ForSeed(data, opts);
  }
  if (data.formatVersion === 2) {
    return normalizeV2ForSeed(data);
  }
  return normalizeV1ForSeed(data);
}

function normalizeV1ForSeed(data) {
  const now = new Date().toISOString();

  const courses = data.course.courses.map((course) => ({
    ...course,
    authorId: 'system',
    published: true,
    updatedAt: now,
  }));

  const lessons = data.course.lessons.map((lesson) => ({
    ...lesson,
    updatedAt: now,
  }));

  const scenarios = data.scenarios.map((scenario) => ({
    ...scenario,
    authorId: 'system',
    published: true,
    updatedAt: now,
  }));

  const cards = data.cards.map((card) => {
    const cardMeta = card.meta ?? {};
    if (data.cardIndexMeta && data.cardIndexMeta[card.id]) {
      return {
        ...card,
        meta: { ...cardMeta, ...data.cardIndexMeta[card.id] },
        updatedAt: now,
      };
    }
    return { ...card, meta: cardMeta, updatedAt: now };
  });

  return { courses, lessons, scenarios, cards };
}

/**
 * Трансформирует v2 CourseBundle в flat seed-формат.
 */
function normalizeV2ForSeed(data) {
  const now = new Date().toISOString();

  const course = {
    ...data.course,
    authorId: 'system',
    published: true,
    updatedAt: now,
  };

  const programs = [];
  const lessons = [];
  const scenarios = [];
  const cards = [];

  for (const pb of data.programs) {
    const program = {
      ...pb.program,
      order: pb.order,
      lessons: [],
    };
    programs.push(program);

    for (const lb of pb.lessons) {
      const lesson = {
        ...lb.lesson,
        order: lb.order,
        scenarios: [],
      };
      lessons.push(lesson);
      program.lessons.push(lesson);

      for (const sb of lb.scenarios) {
        const scenario = {
          ...sb.scenario,
          order: sb.order,
          cards: [],
          _cardIds: sb.cards.map((c) => c.card.id),
        };
        scenarios.push(scenario);
        lesson.scenarios.push(scenario);

        for (const cb of sb.cards) {
          const card = {
            ...cb.card,
            meta: { ...cb.card.meta, ...cb.meta },
            updatedAt: now,
          };
          cards.push(card);
          scenario.cards.push(card);
        }
      }
    }
  }

  return {
    course,
    programs,
    lessons,
    scenarios,
    cards,
    formatVersion: 2,
  };
}

/** Нормализует языковую пару v4 к `{ known, learning }`. */
function normalizeV4LanguagePair(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    known: source.known ?? source.source ?? 'ru',
    learning: source.learning ?? source.target ?? 'en',
  };
}

/** Санитизирует критерии v4 (переносимые фильтры). */
function sanitizeV4Criteria(value) {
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

/** Строит seed-совместимый `cardSource` из v4-определения и ID контекста. */
function buildV4CardSource(source, cardIds, context) {
  const mode = source?.mode;

  if (mode === 'criteria') {
    return {
      mode: 'criteria',
      criteria: { ...sanitizeV4Criteria(source.criteria), ...context },
      ...(source.limit !== undefined ? { limit: source.limit } : {}),
      ...(source.sort !== undefined ? { sort: source.sort } : {}),
      ...(source.seed !== undefined ? { seed: source.seed } : {}),
    };
  }

  if (mode === 'snapshot') {
    return {
      mode: 'snapshot',
      cardIds,
      criteria: { ...sanitizeV4Criteria(source.criteria), ...context },
      ...(source.limit !== undefined ? { limit: source.limit } : {}),
      frozenAt: source.frozenAt,
    };
  }

  return { mode: 'fixed', cardIds };
}

/** Строит seed-карточку из v4-узла. */
function buildV4SeedCard(node, id, parents, now) {
  const { ref, naturalKey, placeholder, order, meta, ...rest } = node ?? {};
  const cardMeta = { ...(meta && typeof meta === 'object' ? meta : {}) };
  if (cardMeta.pinyin === undefined) cardMeta.pinyin = null;
  if (cardMeta.tones === undefined) cardMeta.tones = null;

  return {
    ...rest,
    id,
    ...parents,
    meta: cardMeta,
    updatedAt: rest.updatedAt ?? now,
  };
}

/**
 * Трансформирует v4 CourseBundle в nested seed-формат.
 *
 * @remarks
 * ID генерируются детерминированно из `<base>-<ref>`; ID из файла
 * (`course.id`, `programId`, `cardIds`, ...) не используются. `ref` —
 * file-local и в seed не сохраняется.
 */
function normalizeV4ForSeed(data, opts = {}) {
  const now = new Date().toISOString();
  const base = v4CourseBase(data, opts);
  const refToId = new Map();

  const courseId = base;
  const programs = [];
  const lessons = [];
  const scenarios = [];
  const cards = [];

  const courseNode = data.course ?? {};
  const languagePair = normalizeV4LanguagePair(courseNode.languagePair);

  const course = {
    id: courseId,
    title: courseNode.title ?? 'Без названия',
    description: courseNode.description ?? '',
    ...(courseNode.slug !== undefined ? { slug: courseNode.slug } : {}),
    languagePair,
    ...(courseNode.practiceSettings !== undefined
      ? { practiceSettings: courseNode.practiceSettings }
      : {}),
    published: courseNode.published ?? false,
    ...(courseNode.order !== undefined ? { order: courseNode.order } : {}),
    ...(courseNode.authoring !== undefined ? { authoring: courseNode.authoring } : {}),
    authorId: 'system',
    updatedAt: courseNode.updatedAt ?? now,
    programIds: [],
  };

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
      courseId,
      order: pi,
      published: programNode.published,
      ...(programNode.requiredTier !== undefined
        ? { requiredTier: programNode.requiredTier }
        : {}),
      ...(programNode.authoringIdea !== undefined
        ? { authoringIdea: programNode.authoringIdea }
        : {}),
      ...(programNode.ideaUpdatedAt !== undefined
        ? { ideaUpdatedAt: programNode.ideaUpdatedAt }
        : {}),
      updatedAt: programNode.updatedAt ?? now,
      lessonIds: [],
      prerequisiteProgramIds: [],
      lessons: [],
    };
    programs.push(program);
    programEntries.push({ ref: programRef, node: programNode, program });

    for (const [li, lessonNode] of (programNode.lessons ?? []).entries()) {
      const lessonRef = nodeRef(lessonNode, `${programRef}/l${li}`);
      const lessonId = v4RefId(base, lessonRef);
      refToId.set(lessonRef, lessonId);

      const lesson = {
        id: lessonId,
        title: lessonNode.title ?? '',
        description: lessonNode.description ?? '',
        programId,
        courseId,
        order: li,
        published: lessonNode.published,
        ...(lessonNode.requiredTier !== undefined
          ? { requiredTier: lessonNode.requiredTier }
          : {}),
        updatedAt: lessonNode.updatedAt ?? now,
        scenarioIds: [],
        prerequisiteLessonIds: [],
        scenarios: [],
      };
      lessons.push(lesson);
      lessonEntries.push({ ref: lessonRef, node: lessonNode, lesson });
      program.lessons.push(lesson);
      program.lessonIds.push(lessonId);

      for (const [si, scenarioNode] of (lessonNode.scenarios ?? []).entries()) {
        const scenarioRef = nodeRef(scenarioNode, `${lessonRef}/s${si}`);
        const scenarioId = v4RefId(base, scenarioRef);
        refToId.set(scenarioRef, scenarioId);

        const cardIds = [];
        const scenarioCards = [];

        for (const [ci, cardNode] of (scenarioNode.cards ?? []).entries()) {
          const cardRef = nodeRef(cardNode, `${scenarioRef}/c${ci}`);
          const cardId = v4RefId(base, cardRef);
          refToId.set(cardRef, cardId);

          const card = buildV4SeedCard(
            cardNode,
            cardId,
            { courseId, programId, lessonId: lessonId, scenarioId },
            now,
          );
          cards.push(card);
          scenarioCards.push(card);
          cardIds.push(cardId);
        }

        const context = { courseId, programId, lessonId, scenarioId };
        const scenario = {
          id: scenarioId,
          title: scenarioNode.title ?? '',
          description: scenarioNode.description ?? '',
          lessonId,
          programId,
          courseId,
          order: si,
          published: scenarioNode.published ?? false,
          ...(scenarioNode.requiredTier !== undefined
            ? { requiredTier: scenarioNode.requiredTier }
            : {}),
          updatedAt: scenarioNode.updatedAt ?? now,
          languagePair,
          cardSource: buildV4CardSource(scenarioNode.cardSource, cardIds, context),
          cards: scenarioCards,
        };
        scenarios.push(scenario);
        lesson.scenarios.push(scenario);
        lesson.scenarioIds.push(scenarioId);
      }
    }
  }

  // Detached cards (card-root под criteria-сценарием) — вкладываются в
  // сценарий из scope.path; criteria не получает cardIds.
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

        const card = buildV4SeedCard(
          cardNode,
          cardId,
          {
            courseId,
            programId: scenario.programId,
            lessonId: scenario.lessonId,
            scenarioId: scenario.id,
          },
          now,
        );
        cards.push(card);
        scenario.cards.push(card);
      }
    }
  }

  // Проход 2: prerequisites по ref.
  for (const { node, program } of programEntries) {
    program.prerequisiteProgramIds = (node.prerequisiteRefs ?? [])
      .map((ref) => refToId.get(ref))
      .filter((id) => id !== undefined);
  }

  for (const { node, lesson } of lessonEntries) {
    lesson.prerequisiteLessonIds = (node.prerequisiteRefs ?? [])
      .map((ref) => refToId.get(ref))
      .filter((id) => id !== undefined);
  }

  course.programIds = programs.map((program) => program.id);

  return {
    formatVersion: 4,
    course: { ...course, programs },
    programs,
    lessons,
    scenarios,
    cards,
  };
}

// ─── Запись файлов ────────────────────────────────────────────────────────────

function writeJson(relativePath, payload) {
  const fullPath = join(dataDir, relativePath.replace(/^\/$/, ''));
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`  ✓ ${relativePath}`);
}

function writeSeedFiles(slug, normalized) {
  // Для v2/v4 пишем nested format (как в seed-файлах)
  if (normalized.formatVersion === 2 || normalized.formatVersion === 4) {
    const courseFile = `courses/${slug}.json`;
    const nestedFixture = {
      id: normalized.course.id,
      title: normalized.course.title,
      description: normalized.course.description,
      languagePair: normalized.course.languagePair,
      practiceSettings: normalized.course.practiceSettings,
      published: normalized.course.published,
      authoring: normalized.course.authoring,
      updatedAt: normalized.course.updatedAt,
      programs: normalized.programs,
    };
    writeJson(courseFile, nestedFixture);
    return { courseFile };
  }

  // Для v1 пишем legacy flat format
  const courseFile = `courses/${slug}-course.json`;
  const scenarioFile = `scenarios/${slug}-scenarios.json`;
  const cardsFile = `${slug}-cards.json`;

  writeJson(courseFile, { courses: normalized.courses, lessons: normalized.lessons });
  writeJson(scenarioFile, { scenarios: normalized.scenarios });
  writeJson(cardsFile, { cards: normalized.cards });

  return { courseFile, scenarioFile, cardsFile };
}

// ─── Обновление manifest ──────────────────────────────────────────────────────

function updateManifest(files) {
  const manifestPath = join(dataDir, 'content-manifest.json');
  let manifest;

  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    manifest = { version: 1, cardFiles: [], scenarioFiles: [], courseFiles: [] };
  }

  const addUnique = (arr, item) => (arr.includes(item) ? arr : [...arr, item]);

  // Для v2/v4 (nested format) — только courseFile
  if (files.courseFile) {
    manifest.courseFiles = addUnique(manifest.courseFiles, `/${files.courseFile}`);
  }
  if (files.scenarioFile) {
    manifest.scenarioFiles = addUnique(manifest.scenarioFiles, `/${files.scenarioFile}`);
  }
  if (files.cardsFile) {
    manifest.cardFiles = addUnique(manifest.cardFiles, files.cardsFile);
  }

  writeJson('content-manifest.json', manifest);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

function main() {
  const opts = parseArgs();

  if (!opts.bundle || !opts.slug) {
    console.error('Использование:');
    console.error('  node scripts/import-course-bundle.mjs --bundle <path> --slug <slug> [--replace]');
    console.error('');
    console.error('  --bundle   Путь к CourseBundle JSON (обязательно)');
    console.error('  --slug     Уникальный идентификатор для имен файлов (обязательно)');
    console.error('  --replace  Перезаписать существующие файлы seed, если курс с таким id уже есть');
    process.exit(1);
  }

  // 1. Чтение
  let raw;
  try {
    raw = readFileSync(opts.bundle, 'utf8');
  } catch (err) {
    console.error(`Ошибка чтения файла: ${err.message}`);
    process.exit(1);
  }

  // 2. Парсинг
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    console.error(`Ошибка парсинга JSON: ${err.message}`);
    process.exit(1);
  }

  // 3. Валидация
  const validation = validateBundle(data);
  for (const warning of validation.warnings ?? []) {
    console.warn(`  ⚠ ${warning}`);
  }
  if (!validation.valid) {
    console.error('Ошибки валидации пакета:');
    for (const error of validation.errors) {
      console.error(`  ✗ ${error}`);
    }
    process.exit(1);
  }

  // 4. Проверка коллизий
  const existingIds = loadExistingIds();
  const collisions = checkCollisions(data, existingIds, opts);

  if (collisions.length > 0) {
    if (opts.replace) {
      console.log('Предупреждение: найдены коллизии id, но используется --replace:');
      for (const c of collisions) {
        console.log(`  ⚠ ${c}`);
      }
    } else {
      console.error('Найдены коллизии id с существующим seed. Используйте --replace для перезаписи:');
      for (const c of collisions) {
        console.error(`  ✗ ${c}`);
      }
      process.exit(1);
    }
  }

  // 5. Нормализация
  const normalized = normalizeForSeed(data, opts);

  // 6. Запись файлов
  const courseTitle =
    data.formatVersion === 2 || data.formatVersion === 4
      ? normalized.course?.title ?? 'без названия'
      : normalized.courses?.[0]?.title ?? 'без названия';
  console.log(`\nИмпорт курса «${courseTitle}»:`);
  const files = writeSeedFiles(opts.slug, normalized);

  // 7. Обновление manifest
  updateManifest(files);

  const courseId =
    data.formatVersion === 2 || data.formatVersion === 4
      ? normalized.course?.id
      : normalized.courses?.[0]?.id;
  console.log(`\nГотово. Курс добавлен в seed.`);
  console.log(`  slug: ${opts.slug}`);
  console.log(`  course id: ${courseId}`);
  console.log(`  format: v${data.formatVersion}`);
  console.log(`  manifest: ${join(dataDir, 'content-manifest.json')}`);
  console.log(`\nНе забудьте проверить изменения и сделать commit.`);
}

main();
