/**
 * Генерирует карту `legacy v2 ID → детерминированный v4 ID` для миграции
 * overlay и прогресса обучения.
 *
 * Карта нужна только на время перехода seed-контента на CourseBundle v4.
 * Карточки в карту не попадают: у v4-карточек есть `slug`, совпадающий с
 * прежним ID, поэтому их соответствие вычисляется в рантайме.
 *
 * Запуск: node scripts/generate-legacy-seed-id-map.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
// Legacy v2-источники живут в scripts/fixtures/v2 и не отдаются приложению.
const exportDir = join(root, 'scripts/fixtures/v2');
const v4Dir = join(root, 'public/data/export/v4');
const outputFile = join(root, 'src/app/entities/content-seed/legacy-seed-id-map.ts');

/** Соответствие v2-файлов и v4-файлов. */
const COURSE_FILES = [
  {
    v2: 'course-cpp-complete.linguacode-course.json',
    v4: 'course-course.cpp-complete.json',
  },
  {
    v2: 'course-ru-perl-interview.linguacode-course.json',
    v4: 'course-course.ru-perl-interview.json',
  },
  {
    v2: 'course-demo-card-kinds.linguacode-course.json',
    v4: 'course-course.demo-card-kinds.json',
  },
  {
    v2: 'course-zh-a1.linguacode-course.json',
    v4: 'course-course.zh-radicals-214.json',
  },
  {
    v2: 'course-zh-conversation.linguacode-course.json',
    v4: 'course-course.zh-radicals-214.json',
  },
  {
    v2: 'course-zh-radicals-214.linguacode-course.json',
    v4: 'course-course.zh-radicals-214.json',
  },
];

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Приводит строку к безопасной части ID (как в CLI-импорте). */
function idPart(value, fallback) {
  const normalized = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9._~-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : fallback;
}

function nodeId(base, ref) {
  return `${base}-${idPart(ref, 'node')}`;
}

function byTitle(items, title, label, warnings) {
  const matches = items.filter((item) => item.title === title);
  if (matches.length === 0) {
    warnings.push(`${label}: не найден узел с title="${title}"`);
    return undefined;
  }
  if (matches.length > 1) {
    warnings.push(`${label}: несколько узлов с title="${title}" (${matches.length})`);
  }
  return matches[0];
}

/**
 * Ищет v4-сценарий по пересечению slug карточек.
 *
 * В C++-курсе заголовки сценариев повторяются, поэтому title недостаточно.
 * Набор `card.slug` в v4 совпадает с набором `card.id` в v2.
 */
function matchScenarioByCards(scenarioWrapper, v4Scenarios) {
  const legacyCardIds = new Set(
    (scenarioWrapper.cards ?? []).map((cardWrapper) => cardWrapper.card.id),
  );
  if (legacyCardIds.size === 0) {
    return undefined;
  }

  let best;
  let bestScore = 0;
  let bestCount = 0;
  for (const candidate of v4Scenarios) {
    const candidateSlugs = new Set((candidate.cards ?? []).map((card) => card.slug));
    let score = 0;
    for (const legacyId of legacyCardIds) {
      if (candidateSlugs.has(legacyId)) score++;
    }
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
      bestCount = 1;
    } else if (score === bestScore && score > 0) {
      bestCount++;
    }
  }

  return bestScore > 0 && bestCount === 1 ? best : undefined;
}

const map = {};
const warnings = [];
const v4Cache = new Map();

for (const { v2: v2File, v4: v4File } of COURSE_FILES) {
  const v2 = readJson(join(exportDir, v2File));
  let v4 = v4Cache.get(v4File);
  if (!v4) {
    v4 = readJson(join(v4Dir, v4File));
    v4Cache.set(v4File, v4);
  }

  const base = v4.course.slug;
  map[v2.course.id] = base;

  for (const programWrapper of v2.programs ?? []) {
    const program = programWrapper.program;
    const v4Program = byTitle(v4.course.programs, program.title, `${v2File} / program`, warnings);
    if (!v4Program) continue;
    map[program.id] = nodeId(base, v4Program.ref ?? 'p0');

    for (const lessonWrapper of programWrapper.lessons ?? []) {
      const lesson = lessonWrapper.lesson;
      const v4Lesson = byTitle(
        v4Program.lessons ?? [],
        lesson.title,
        `${v2File} / lesson`,
        warnings,
      );
      if (!v4Lesson) continue;
      map[lesson.id] = nodeId(base, v4Lesson.ref);

      for (const scenarioWrapper of lessonWrapper.scenarios ?? []) {
        const scenario = scenarioWrapper.scenario;
        const v4Scenario =
          matchScenarioByCards(scenarioWrapper, v4Lesson.scenarios ?? []) ??
          byTitle(v4Lesson.scenarios ?? [], scenario.title, `${v2File} / scenario`, warnings);
        if (!v4Scenario) continue;
        map[scenario.id] = nodeId(base, v4Scenario.ref);
      }
    }
  }
}

const sorted = Object.fromEntries(
  Object.entries(map).sort(([left], [right]) => left.localeCompare(right)),
);

const header = `/**
 * Карта \`legacy v2 ID → детерминированный v4 ID\`.
 *
 * @remarks
 * Сгенерирована скриптом \`scripts/generate-legacy-seed-id-map.mjs\`.
 * Используется только для одноразовой миграции overlay и прогресса при
 * переходе seed-контента на CourseBundle v4. Карточки сюда не входят:
 * их соответствие вычисляется по \`card.slug\`.
 */
`;

writeFileSync(
  outputFile,
  `${header}export const LEGACY_SEED_ID_MAP: Readonly<Record<string, string>> = ${JSON.stringify(sorted, null, 2)};\n`,
);

// Приводим файл к стилю проекта, чтобы `npm run format` не падал.
execFileSync(
  process.execPath,
  [join(root, 'node_modules/prettier/bin/prettier.cjs'), '--write', outputFile],
  {
    cwd: root,
    stdio: 'ignore',
  },
);

console.log(`Wrote ${outputFile}: ${Object.keys(sorted).length} entries`);
if (warnings.length > 0) {
  console.warn(`Warnings (${warnings.length}):`);
  for (const warning of warnings.slice(0, 50)) {
    console.warn(`  - ${warning}`);
  }
}
