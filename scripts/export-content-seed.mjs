/**
 * Экспортирует seed-контент в CourseBundle v4 и обновляет манифест.
 *
 * @remarks
 * Источником для конвертации служат legacy v2-фикстуры из
 * `scripts/fixtures/v2/`. Они не отдаются приложению и не попадают в
 * service worker. Результат пишется в `public/data/export/v4/`.
 *
 * Запуск: node scripts/export-content-seed.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'public/data/content-manifest.json');

const COURSE_FILES = [
  '/export/v4/course-course.cpp-complete.json',
  '/export/v4/course-course.demo-card-kinds.json',
  '/export/v4/course-course.ru-perl-interview.json',
  '/export/v4/course-course.zh-radicals-214.json',
];

execFileSync('node', [join(root, 'scripts/v2-to-v4.mjs')], {
  cwd: root,
  stdio: 'inherit',
});

for (const file of COURSE_FILES) {
  const fullPath = join(root, 'public/data', file.replace(/^\//, ''));
  if (!existsSync(fullPath)) {
    console.error(`[ERROR] Missing v4 fixture: ${fullPath}`);
    process.exit(1);
  }
}

let previousVersion = 40;
try {
  const previous = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (Number.isFinite(previous.version)) {
    previousVersion = previous.version;
  }
} catch {
  // Манифест отсутствует или повреждён — начинаем с базовой версии.
}

const manifest = {
  version: previousVersion + 1,
  courseFiles: COURSE_FILES,
};

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log('Exported content seed (CourseBundle v4):');
console.log(`  courses: ${COURSE_FILES.length}`);
console.log(`  manifest: ${manifestPath} (version ${manifest.version})`);
