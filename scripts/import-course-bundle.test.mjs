/**
 * import-course-bundle.test.mjs
 *
 * Тесты для import-course-bundle.mjs.
 * Запуск: node scripts/import-course-bundle.test.mjs
 */

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// ─── Helpers ─────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

function assertEqual(actual, expected, message) {
  if (actual === expected) {
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    failed++;
  }
}

function assertDeepEqual(actual, expected, message) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) {
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message} — expected ${b}, got ${a}`);
    failed++;
  }
}

// ─── Test: validateBundle ────────────────────────────────────────────────────

function testValidateBundle() {
  console.log('\n# validateBundle');

  // Загружаем функции из модуля через динамический импорт
  // Вместо этого тестируем логику напрямую

  const validBundle = {
    formatVersion: 1,
    exportedAt: '2026-06-15T00:00:00.000Z',
    sourceAuthorId: 'local-user',
    course: {
      courses: [{ id: 'c1', title: 'Test' }],
      lessons: [{ id: 'l1', courseId: 'c1', title: 'L1', scenarioIds: ['s1'] }],
    },
    scenarios: [{ id: 's1', title: 'S1', cardSource: { mode: 'fixed', cardIds: ['card-1'] } }],
    cards: [{ id: 'card-1', kind: 'select', title: 'C1' }],
    cardIndexMeta: { 'card-1': { difficulty: 'beginner' } },
  };

  // Test 1: valid bundle
  const errors1 = validateBundleLogic(validBundle);
  assertEqual(errors1.length, 0, 'valid bundle should have no errors');

  // Test 2: wrong formatVersion
  const errors2 = validateBundleLogic({ ...validBundle, formatVersion: 999 });
  assert(errors2.some((e) => e.includes('формата')), 'should reject wrong formatVersion');

  // Test 3: missing exportedAt
  const errors3 = validateBundleLogic({ ...validBundle, exportedAt: '' });
  assert(errors3.some((e) => e.includes('exportedAt')), 'should reject missing exportedAt');

  // Test 4: missing course.courses
  const errors4 = validateBundleLogic({ ...validBundle, course: {} });
  assert(errors4.some((e) => e.includes('course.courses')), 'should reject missing course.courses');

  // Test 5: missing scenarios
  const errors5 = validateBundleLogic({ ...validBundle, scenarios: undefined });
  assert(errors5.some((e) => e.includes('scenarios')), 'should reject missing scenarios');

  // Test 6: missing cards
  const errors6 = validateBundleLogic({ ...validBundle, cards: undefined });
  assert(errors6.some((e) => e.includes('cards')), 'should reject missing cards');

  // Test 7: missing cardIndexMeta
  const errors7 = validateBundleLogic({ ...validBundle, cardIndexMeta: undefined });
  assert(errors7.some((e) => e.includes('cardIndexMeta')), 'should reject missing cardIndexMeta');

  // Test 8: more than one course
  const errors8 = validateBundleLogic({
    ...validBundle,
    course: { courses: [{ id: 'c1' }, { id: 'c2' }], lessons: [] },
  });
  assert(errors8.some((e) => e.includes('1')), 'should reject more than 1 course');
}

function validateBundleLogic(data) {
  const errors = [];

  if (!data || typeof data !== 'object') {
    return ['Файл не содержит JSON-объект'];
  }

  if (data.formatVersion !== 1) {
    errors.push(`Неподдерживаемая версия формата: ${data.formatVersion}. Ожидается: 1`);
  }

  if (!data.exportedAt) {
    errors.push('Отсутствует дата экспорта (exportedAt)');
  }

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

  if (!data.cardIndexMeta || typeof data.cardIndexMeta !== 'object') {
    errors.push('Отсутствует cardIndexMeta');
  }

  if (data.course?.courses?.length !== 1) {
    errors.push(`Пакет должен содержать ровно 1 курс, найдено: ${data.course?.courses?.length ?? 0}`);
  }

  return errors;
}

// ─── Test: checkCollisions ───────────────────────────────────────────────────

function testCheckCollisions() {
  console.log('\n# checkCollisions');

  const data = {
    course: { courses: [{ id: 'course-1' }], lessons: [{ id: 'lesson-1' }] },
    scenarios: [{ id: 'scenario-1' }],
    cards: [{ id: 'card-1' }],
  };

  const existingIds = {
    courses: new Set(['course-existing']),
    lessons: new Set(['lesson-existing']),
    scenarios: new Set(['scenario-existing']),
    cards: new Set(['card-existing']),
  };

  const collisions1 = checkCollisionsLogic(data, existingIds);
  assertEqual(collisions1.length, 0, 'no collisions when ids are unique');

  const existingIds2 = {
    courses: new Set(['course-1']),
    lessons: new Set(['lesson-1']),
    scenarios: new Set(['scenario-1']),
    cards: new Set(['card-1']),
  };

  const collisions2 = checkCollisionsLogic(data, existingIds2);
  assertEqual(collisions2.length, 4, '4 collisions when all ids exist');
  assert(collisions2.some((c) => c.includes('course-1')), 'collision message mentions course id');
  assert(collisions2.some((c) => c.includes('card-1')), 'collision message mentions card id');
}

function checkCollisionsLogic(data, existingIds) {
  const collisions = [];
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

  return collisions;
}

// ─── Test: normalizeForSeed ──────────────────────────────────────────────────

function testNormalizeForSeed() {
  console.log('\n# normalizeForSeed');

  const data = {
    course: {
      courses: [{ id: 'c1', title: 'Test', authorId: 'local-user', published: false }],
      lessons: [{ id: 'l1', courseId: 'c1', title: 'L1' }],
    },
    scenarios: [{ id: 's1', title: 'S1', authorId: 'local-user', published: false }],
    cards: [{ id: 'card-1', kind: 'select', title: 'C1' }],
    cardIndexMeta: { 'card-1': { difficulty: 'beginner' } },
  };

  const normalized = normalizeForSeedLogic(data);

  assertEqual(normalized.courses[0].authorId, 'system', 'course authorId → system');
  assertEqual(normalized.courses[0].published, true, 'course published → true');
  assertEqual(normalized.scenarios[0].authorId, 'system', 'scenario authorId → system');
  assertEqual(normalized.scenarios[0].published, true, 'scenario published → true');
  assert(typeof normalized.courses[0].updatedAt === 'string', 'course updatedAt is string');
  assert(typeof normalized.scenarios[0].updatedAt === 'string', 'scenario updatedAt is string');
  assertDeepEqual(
    normalized.cardIndexMeta,
    { 'card-1': { difficulty: 'beginner' } },
    'cardIndexMeta preserved',
  );
}

function normalizeForSeedLogic(data) {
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

  const cards = data.cards.map((card) => ({
    ...card,
    updatedAt: now,
  }));

  return { courses, lessons, scenarios, cards, cardIndexMeta: data.cardIndexMeta };
}

// ─── Test: manifest merge (idempotent re-import) ─────────────────────────────

function testManifestMerge() {
  console.log('\n# manifest merge');

  const manifest = {
    version: 1,
    cardFiles: ['select-cards.json', 'radicals-course-cards.json'],
    scenarioFiles: ['/scenarios/demo-scenarios.json', '/scenarios/radicals-scenarios.json'],
    courseFiles: ['/courses/demo-courses.json', '/courses/radicals-214-course.json'],
  };

  const addUnique = (arr, item) => (arr.includes(item) ? arr : [...arr, item]);

  // Add new files
  manifest.cardFiles = addUnique(manifest.cardFiles, 'my-course-cards.json');
  manifest.scenarioFiles = addUnique(manifest.scenarioFiles, '/scenarios/my-course-scenarios.json');
  manifest.courseFiles = addUnique(manifest.courseFiles, '/courses/my-course-course.json');

  assertEqual(manifest.cardFiles.length, 3, 'cardFiles has 3 entries after add');
  assertEqual(manifest.scenarioFiles.length, 3, 'scenarioFiles has 3 entries after add');
  assertEqual(manifest.courseFiles.length, 3, 'courseFiles has 3 entries after add');

  // Re-import (idempotent)
  manifest.cardFiles = addUnique(manifest.cardFiles, 'my-course-cards.json');
  manifest.scenarioFiles = addUnique(manifest.scenarioFiles, '/scenarios/my-course-scenarios.json');
  manifest.courseFiles = addUnique(manifest.courseFiles, '/courses/my-course-course.json');

  assertEqual(manifest.cardFiles.length, 3, 'cardFiles still 3 after re-import');
  assertEqual(manifest.scenarioFiles.length, 3, 'scenarioFiles still 3 after re-import');
  assertEqual(manifest.courseFiles.length, 3, 'courseFiles still 3 after re-import');
}

// ─── Test: file writing and reading ──────────────────────────────────────────

function testFileRoundtrip() {
  console.log('\n# file roundtrip');

  const tmpDir = mkdtempSync(join(tmpdir(), 'course-bundle-test-'));
  const dataDir = join(tmpDir, 'public/data');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(join(dataDir, 'courses'), { recursive: true });
  mkdirSync(join(dataDir, 'scenarios'), { recursive: true });

  const bundle = {
    formatVersion: 1,
    exportedAt: '2026-06-15T00:00:00.000Z',
    course: {
      courses: [{ id: 'course-test', title: 'Test', authorId: 'local-user', published: false, lessonIds: ['l1'] }],
      lessons: [{ id: 'l1', courseId: 'course-test', title: 'L1', scenarioIds: ['s1'] }],
    },
    scenarios: [{ id: 's1', title: 'S1', authorId: 'local-user', published: false, cardSource: { mode: 'fixed', cardIds: ['c1'] } }],
    cards: [{ id: 'c1', kind: 'select', title: 'C1' }],
    cardIndexMeta: { c1: { difficulty: 'beginner' } },
  };

  // Write bundle file
  const bundlePath = join(tmpDir, 'bundle.json');
  writeFileSync(bundlePath, JSON.stringify(bundle));

  // Read back
  const raw = readFileSync(bundlePath, 'utf8');
  const parsed = JSON.parse(raw);

  assertEqual(parsed.formatVersion, 1, 'formatVersion preserved after roundtrip');
  assertEqual(parsed.course.courses[0].id, 'course-test', 'course id preserved');

  // Cleanup
  rmSync(tmpDir, { recursive: true });
}

// ─── Test: v4 import (CLI, deterministic seed IDs) ───────────────────────────

const scriptDir = dirname(fileURLToPath(import.meta.url));
const importScript = join(scriptDir, 'import', 'import-course-bundle.mjs');
const v4Fixture = join(scriptDir, 'fixtures', 'course-v4.fixture.json');

/** Запускает CLI импорта с изолированной data-директорией. */
function runImportCli(bundlePath, slug, dataDir, replace = false) {
  const args = [importScript, '--bundle', bundlePath, '--slug', slug];
  if (replace) args.push('--replace');
  try {
    const stdout = execFileSync('node', args, {
      encoding: 'utf8',
      env: { ...process.env, LINGUACODE_DATA_DIR: dataDir },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      code: err.status ?? 1,
      stdout: err.stdout ?? '',
      stderr: err.stderr ?? '',
    };
  }
}

/** Рекурсивно ищет ID-подобные ключи. */
function hasIdField(value) {
  if (Array.isArray(value)) return value.some((item) => hasIdField(item));
  if (value && typeof value === 'object') {
    return Object.entries(value).some(
      ([key, child]) => /^id$|Id$/.test(key) || hasIdField(child),
    );
  }
  return false;
}

/** Удаляет волатильные timestamp-ы для сравнения идемпотентности. */
function stripVolatile(value) {
  if (Array.isArray(value)) return value.map((item) => stripVolatile(item));
  if (value && typeof value === 'object') {
    const result = {};
    for (const [key, child] of Object.entries(value)) {
      if (key === 'updatedAt' || key === 'createdAt' || key === 'exportedAt') continue;
      result[key] = stripVolatile(child);
    }
    return result;
  }
  return value;
}

function testV4Import() {
  console.log('\n# v4 import (deterministic seed IDs)');

  const tmpDir = mkdtempSync(join(tmpdir(), 'course-bundle-v4-'));
  const fixtureData = JSON.parse(readFileSync(v4Fixture, 'utf8'));

  assert(!hasIdField(fixtureData), 'v4 fixture не содержит ID-полей');

  const first = runImportCli(v4Fixture, 'fixture-v4', tmpDir);
  assertEqual(first.code, 0, 'v4 fixture импортируется');

  const seedPath = join(tmpDir, 'courses', 'fixture-v4.json');
  const seed = JSON.parse(readFileSync(seedPath, 'utf8'));

  assertEqual(seed.id, 'fixture-v4-course', 'course id из slug');
  assertEqual(seed.programs.length, 2, '2 программы');
  assertEqual(seed.programs[0].id, 'fixture-v4-course-p0', 'program id: <slug>-p0');
  assertEqual(seed.programs[0].lessons[0].id, 'fixture-v4-course-p0-l0', 'lesson id: <slug>-p0-l0');
  assertEqual(
    seed.programs[0].lessons[0].scenarios[0].id,
    'fixture-v4-course-p0-l0-s0',
    'scenario id: <slug>-p0-l0-s0',
  );
  assertEqual(
    seed.programs[0].lessons[0].scenarios[0].cards[0].id,
    'fixture-v4-course-p0-l0-s0-c0',
    'card id: <slug>-p0-l0-s0-c0',
  );
  assertDeepEqual(seed.programs[0].lessonIds, [
    'fixture-v4-course-p0-l0',
    'fixture-v4-course-p0-l1',
  ], 'program.lessonIds восстановлены');
  assertDeepEqual(
    seed.programs[0].lessons[0].scenarioIds,
    ['fixture-v4-course-p0-l0-s0', 'fixture-v4-course-p0-l0-s1'],
    'lesson.scenarioIds восстановлены',
  );

  const fixed = seed.programs[0].lessons[0].scenarios[0];
  assertDeepEqual(
    fixed.cardSource,
    {
      mode: 'fixed',
      cardIds: ['fixture-v4-course-p0-l0-s0-c0', 'fixture-v4-course-p0-l0-s0-c1'],
    },
    'fixed cardSource восстановлен из cards[]',
  );

  const criteria = seed.programs[0].lessons[0].scenarios[1];
  assertEqual(criteria.cardSource.mode, 'criteria', 'criteria mode сохранён');
  assertEqual(criteria.cardSource.criteria.courseId, 'fixture-v4-course', 'criteria.courseId восстановлен');
  assertEqual(criteria.cardSource.criteria.scenarioId, criteria.id, 'criteria.scenarioId восстановлен');
  assertDeepEqual(criteria.cards, [], 'criteria-сценарий без карточек');

  const snapshot = seed.programs[0].lessons[1].scenarios[0];
  assertEqual(snapshot.cardSource.mode, 'snapshot', 'snapshot mode сохранён');
  assertDeepEqual(
    snapshot.cardSource.cardIds,
    ['fixture-v4-course-p0-l1-s0-c0'],
    'snapshot cardIds из вложенных карточек',
  );
  assertEqual(
    snapshot.cardSource.frozenAt,
    '2026-11-21T00:00:00.000Z',
    'snapshot.frozenAt сохранён',
  );

  assertDeepEqual(
    seed.programs[0].lessons[1].prerequisiteLessonIds,
    ['fixture-v4-course-p0-l0'],
    'lesson prerequisiteRefs → prerequisiteLessonIds',
  );
  assertDeepEqual(
    seed.programs[1].prerequisiteProgramIds,
    ['fixture-v4-course-p0'],
    'program prerequisiteRefs → prerequisiteProgramIds',
  );

  // Повторный импорт без --replace отклоняется коллизией.
  const second = runImportCli(v4Fixture, 'fixture-v4', tmpDir);
  assert(second.code !== 0, 'повторный импорт без --replace отклоняется');
  assert(second.stderr.includes('уже существует'), 'сообщение о коллизии');

  // С --replace seed-ID не меняются (идемпотентность).
  const third = runImportCli(v4Fixture, 'fixture-v4', tmpDir, true);
  assertEqual(third.code, 0, 'повторный импорт с --replace проходит');
  const seedAgain = JSON.parse(readFileSync(seedPath, 'utf8'));
  assertDeepEqual(
    stripVolatile(seedAgain),
    stripVolatile(seed),
    'повторный импорт даёт те же seed-ID и связи',
  );

  // Негативные кейсы v4.
  const writeBundle = (name, payload) => {
    const path = join(tmpDir, name);
    writeFileSync(path, JSON.stringify(payload));
    return path;
  };

  const withId = JSON.parse(JSON.stringify(fixtureData));
  withId.course.id = 'legacy-id';
  const idResult = runImportCli(writeBundle('invalid-id.json', withId), 'invalid-id', tmpDir);
  assert(idResult.code !== 0, 'ID-поле отклоняется');
  assert(idResult.stderr.includes('V4_ID_FIELD'), 'ошибка V4_ID_FIELD');

  const dangling = JSON.parse(JSON.stringify(fixtureData));
  dangling.course.programs[0].lessons[1].prerequisiteRefs = ['p0/l99'];
  const danglingResult = runImportCli(writeBundle('dangling.json', dangling), 'dangling', tmpDir);
  assert(danglingResult.code !== 0, 'dangling prerequisiteRefs отклоняется');
  assert(danglingResult.stderr.includes('V4_DANGLING_REF'), 'ошибка V4_DANGLING_REF');

  const criteriaTrue = JSON.parse(JSON.stringify(fixtureData));
  criteriaTrue.course.programs[0].lessons[0].scenarios[1].cardSource.resolvable = true;
  const criteriaResult = runImportCli(writeBundle('criteria.json', criteriaTrue), 'criteria', tmpDir);
  assert(criteriaResult.code !== 0, 'criteria.resolvable !== false отклоняется');
  assert(criteriaResult.stderr.includes('V4_INVALID_CRITERIA'), 'ошибка V4_INVALID_CRITERIA');

  const badSnapshot = JSON.parse(JSON.stringify(fixtureData));
  delete badSnapshot.course.programs[0].lessons[1].scenarios[0].cardSource.frozenAt;
  const snapshotResult = runImportCli(writeBundle('snapshot.json', badSnapshot), 'snapshot', tmpDir);
  assert(snapshotResult.code !== 0, 'snapshot без frozenAt отклоняется');
  assert(snapshotResult.stderr.includes('V4_INVALID_SNAPSHOT'), 'ошибка V4_INVALID_SNAPSHOT');

  rmSync(tmpDir, { recursive: true, force: true });
}

// ─── Main ────────────────────────────────────────────────────────────────────

console.log('=== import-course-bundle tests ===');

testValidateBundle();
testCheckCollisions();
testNormalizeForSeed();
testManifestMerge();
testFileRoundtrip();
testV4Import();

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);

if (failed > 0) {
  process.exit(1);
}
