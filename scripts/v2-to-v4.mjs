/**
 * Конвертирует legacy CourseBundle v2 в seed-фикстуры CourseBundle v4.
 *
 * @remarks
 * v2-файлы лежат в `scripts/fixtures/v2/` и не отдаются приложению. Скрипт
 * собирает из них 4 v4-файла в `public/data/export/v4/`, добавляет authoring,
 * выставляет системного автора и не переносит ложные `externalReferences`.
 *
 * Запуск: node scripts/v2-to-v4.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const v2Dir = join(root, 'scripts/fixtures/v2');
const v4Dir = join(root, 'public/data/export/v4');

const ZH_DESCRIPTION =
  'Китайский язык: разговорная практика, курс A1 и 214 классических ключей (康熙部首). ' +
  'Включает приветствия, базовые иероглифы, прописывание формы и порядка черт каждого радикала.';

/** Группы v2-файлов → один v4-файл. */
const GROUPS = [
  {
    v4: 'course-course.cpp-complete.json',
    sources: ['course-cpp-complete.linguacode-course.json'],
  },
  {
    v4: 'course-course.demo-card-kinds.json',
    sources: ['course-demo-card-kinds.linguacode-course.json'],
    overrides: {
      title: 'Демонстрационные курсы',
      programPublished: true,
    },
  },
  {
    v4: 'course-course.ru-perl-interview.json',
    sources: ['course-ru-perl-interview.linguacode-course.json'],
  },
  {
    v4: 'course-course.zh-radicals-214.json',
    sources: [
      'course-zh-conversation.linguacode-course.json',
      'course-zh-a1.linguacode-course.json',
      'course-zh-radicals-214.linguacode-course.json',
    ],
    overrides: {
      title: 'Китайский язык',
      description: ZH_DESCRIPTION,
      authoringFrom: 'course-zh-radicals-214.linguacode-course.json',
    },
  },
];

const CARD_OMIT_KEYS = new Set([
  'id',
  'courseId',
  'programId',
  'lessonId',
  'scenarioId',
  'authorId',
  'languagePairId',
  'order',
  'meta',
  'naturalKey',
  'ref',
  'placeholder',
]);

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function omit(value, keys) {
  const result = {};
  for (const [key, item] of Object.entries(value ?? {})) {
    if (!keys.has(key)) result[key] = item;
  }
  return result;
}

function normalizeLanguagePair(pair) {
  return {
    known: pair?.known ?? pair?.source ?? 'ru',
    learning: pair?.learning ?? pair?.target ?? 'en',
  };
}

function normalizeCardMeta(wrapper, card) {
  const source = wrapper?.meta ?? card?.meta ?? {};
  return {
    ...source,
    pinyin: source.pinyin ?? null,
    tones: source.tones ?? null,
  };
}

function sanitizeCriteria(criteria) {
  const source = criteria && typeof criteria === 'object' ? criteria : {};
  const allowed = [
    'query',
    'knownLanguage',
    'learningLanguage',
    'difficulty',
    'kinds',
    'tags',
    'published',
  ];
  const result = {};
  for (const key of allowed) {
    if (source[key] !== undefined) result[key] = source[key];
  }
  return result;
}

function buildCardSource(source) {
  if (source?.mode === 'snapshot') {
    return {
      mode: 'snapshot',
      frozenAt: source.frozenAt ?? new Date().toISOString(),
      ...(source.criteria ? { criteria: sanitizeCriteria(source.criteria) } : {}),
      ...(source.limit !== undefined ? { limit: source.limit } : {}),
    };
  }
  if (source?.mode === 'criteria') {
    return {
      mode: 'criteria',
      criteria: sanitizeCriteria(source.criteria),
      ...(source.limit !== undefined ? { limit: source.limit } : {}),
      ...(source.sort !== undefined ? { sort: source.sort } : {}),
      ...(source.seed !== undefined ? { seed: source.seed } : {}),
      resolvable: false,
    };
  }
  return { mode: 'fixed' };
}

function buildCardNode(cardWrapper, ref) {
  const card = cardWrapper.card ?? cardWrapper;
  const node = omit(card, CARD_OMIT_KEYS);
  node.ref = ref;
  if (card.id) node.slug = card.id;
  node.meta = normalizeCardMeta(cardWrapper, card);
  if (card.authoringIdea !== undefined) node.authoringIdea = card.authoringIdea;
  if (card.ideaUpdatedAt !== undefined) node.ideaUpdatedAt = card.ideaUpdatedAt;
  return node;
}

function buildScenarioNode(scenarioWrapper, ref) {
  const scenario = scenarioWrapper.scenario ?? scenarioWrapper;
  const cards = (scenarioWrapper.cards ?? []).map((cardWrapper, cardIndex) =>
    buildCardNode(cardWrapper, `${ref}/c${cardIndex}`),
  );

  const node = {
    ref,
    title: scenario.title ?? '',
    description: scenario.description ?? '',
    published: scenario.published ?? true,
    cardSource: buildCardSource(scenario.cardSource),
    cards,
  };
  if (scenario.requiredTier !== undefined) node.requiredTier = scenario.requiredTier;
  if (scenario.updatedAt !== undefined) node.updatedAt = scenario.updatedAt;
  if (scenario.authoringIdea !== undefined) node.authoringIdea = scenario.authoringIdea;
  if (scenario.ideaUpdatedAt !== undefined) node.ideaUpdatedAt = scenario.ideaUpdatedAt;
  return node;
}

function buildLessonNode(lessonWrapper, ref, scenarioEntries) {
  const lesson = lessonWrapper.lesson ?? lessonWrapper;
  const scenarios = (lessonWrapper.scenarios ?? []).map((scenarioWrapper, scenarioIndex) => {
    const scenarioRef = `${ref}/s${scenarioIndex}`;
    scenarioEntries.push({
      id: scenarioWrapper.scenario?.id,
      ref: scenarioRef,
    });
    return buildScenarioNode(scenarioWrapper, scenarioRef);
  });

  const node = {
    ref,
    title: lesson.title ?? '',
    description: lesson.description ?? '',
    scenarios,
    prerequisiteRefs: [],
  };
  if (lesson.published !== undefined) node.published = lesson.published;
  if (lesson.requiredTier !== undefined) node.requiredTier = lesson.requiredTier;
  if (lesson.updatedAt !== undefined) node.updatedAt = lesson.updatedAt;
  if (lesson.authoringIdea !== undefined) node.authoringIdea = lesson.authoringIdea;
  if (lesson.ideaUpdatedAt !== undefined) node.ideaUpdatedAt = lesson.ideaUpdatedAt;
  return node;
}

function buildProgramNode(programWrapper, ref, lessonEntries, scenarioEntries) {
  const program = programWrapper.program ?? programWrapper;
  const lessons = (programWrapper.lessons ?? []).map((lessonWrapper, lessonIndex) => {
    const lessonRef = `${ref}/l${lessonIndex}`;
    const lesson = lessonWrapper.lesson ?? lessonWrapper;
    const lessonNode = buildLessonNode(lessonWrapper, lessonRef, scenarioEntries);
    lessonEntries.push({
      id: lesson.id,
      ref: lessonRef,
      node: lessonNode,
      source: lesson,
    });
    return lessonNode;
  });

  const node = {
    ref,
    title: program.title ?? '',
    description: program.description ?? '',
    lessons,
    prerequisiteRefs: [],
  };
  if (program.published !== undefined) node.published = program.published;
  if (program.requiredTier !== undefined) node.requiredTier = program.requiredTier;
  if (program.updatedAt !== undefined) node.updatedAt = program.updatedAt;
  if (program.authoringIdea !== undefined) node.authoringIdea = program.authoringIdea;
  if (program.ideaUpdatedAt !== undefined) node.ideaUpdatedAt = program.ideaUpdatedAt;
  return node;
}

function convertGroup(group) {
  const bundles = group.sources.map((file) => readJson(join(v2Dir, file)));
  const primary = bundles[bundles.length - 1];
  const authoringSource = group.overrides?.authoringFrom
    ? readJson(join(v2Dir, group.overrides.authoringFrom))
    : primary;

  const courseTitle = group.overrides?.title ?? primary.course.title;
  const courseDescription = group.overrides?.description ?? primary.course.description;

  const programIdToRef = new Map();
  const lessonIdToRef = new Map();
  const programEntries = [];
  const lessonEntries = [];
  const scenarioEntries = [];
  const programs = [];

  for (const bundle of bundles) {
    for (const programWrapper of bundle.programs ?? []) {
      const program = programWrapper.program ?? programWrapper;
      const programRef = `p${programs.length}`;
      if (program.id) programIdToRef.set(program.id, programRef);

      const programNode = buildProgramNode(
        programWrapper,
        programRef,
        lessonEntries,
        scenarioEntries,
      );
      if (group.overrides?.programPublished !== undefined) {
        programNode.published = group.overrides.programPublished;
      }

      for (const [lessonIndex, lessonWrapper] of (programWrapper.lessons ?? []).entries()) {
        const lesson = lessonWrapper.lesson ?? lessonWrapper;
        if (lesson.id) {
          lessonIdToRef.set(lesson.id, `${programRef}/l${lessonIndex}`);
        }
      }

      programs.push(programNode);
      programEntries.push({ id: program.id, node: programNode, source: program });
    }
  }

  // prerequisites → refs
  for (const entry of programEntries) {
    entry.node.prerequisiteRefs = (entry.source.prerequisiteProgramIds ?? [])
      .map((id) => programIdToRef.get(id))
      .filter(Boolean);
  }
  for (const entry of lessonEntries) {
    entry.node.prerequisiteRefs = (entry.source.prerequisiteLessonIds ?? [])
      .map((id) => lessonIdToRef.get(id))
      .filter(Boolean);
  }

  let lessonCount = 0;
  let scenarioCount = 0;
  let cardCount = 0;
  for (const program of programs) {
    lessonCount += program.lessons.length;
    for (const lesson of program.lessons) {
      scenarioCount += lesson.scenarios.length;
      for (const scenario of lesson.scenarios) {
        cardCount += scenario.cards.length;
      }
    }
  }

  const courseNode = {
    ref: 'c0',
    title: courseTitle,
    description: courseDescription,
    languagePair: normalizeLanguagePair(primary.course.languagePair),
    published: primary.course.published ?? true,
    programs,
  };
  if (primary.course.id) courseNode.slug = primary.course.id;
  if (primary.course.updatedAt) courseNode.updatedAt = primary.course.updatedAt;
  if (primary.course.practiceSettings) {
    courseNode.practiceSettings = primary.course.practiceSettings;
  }
  if (authoringSource.course?.authoring) {
    courseNode.authoring = authoringSource.course.authoring;
  }

  return {
    formatVersion: 4,
    exportedAt: new Date().toISOString(),
    scope: {
      kind: 'course',
      ref: 'c0',
      title: courseTitle,
      path: [{ kind: 'course', ref: 'c0', title: courseTitle }],
      ancestors: [],
    },
    root: { kind: 'course', ref: 'c0', title: courseTitle },
    course: courseNode,
    stats: {
      programs: programs.length,
      lessons: lessonCount,
      scenarios: scenarioCount,
      cards: cardCount,
    },
    sourceAuthor: { login: 'system' },
  };
}

mkdirSync(v4Dir, { recursive: true });

for (const group of GROUPS) {
  const bundle = convertGroup(group);
  writeFileSync(join(v4Dir, group.v4), `${JSON.stringify(bundle, null, 2)}\n`);
  console.log(`Wrote ${group.v4}`);
}
