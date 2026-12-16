import type {
  HanziComponentDto,
  HanziLevelDto,
  HanziLicenseSource,
  HanziSenseDto,
  HanziSenseExampleDto,
} from '../../../entities/chinese/model';
import type {
  DictionaryArticleContext,
  DictionaryCard,
  DictionarySubject,
} from '../types/dictionary-article.types';

const byOrder = (a: { order?: number }, b: { order?: number }): number =>
  (a.order ?? 0) - (b.order ?? 0);

const sortSenses = (senses: readonly HanziSenseDto[]): HanziSenseDto[] =>
  [...senses].sort((a, b) => (a.senseOrder ?? 0) - (b.senseOrder ?? 0));

const collectExamples = (senses: readonly HanziSenseDto[]): HanziSenseExampleDto[] =>
  senses.flatMap((sense) => sense.examples ?? []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

const licenseKey = (source: HanziLicenseSource): string => `${source.source}|${source.license}`;

const addLicense = (
  target: Map<string, HanziLicenseSource>,
  source: string | undefined,
  license: string | undefined,
): void => {
  if (!source || !license) {
    return;
  }
  const entry = { source, license };
  target.set(licenseKey(entry), entry);
};

/** Собирает и дедуплицирует источники/лицензии по всем секциям статьи. */
export const collectLicenseSources = (subject: DictionarySubject): HanziLicenseSource[] => {
  const result = new Map<string, HanziLicenseSource>();

  if (subject.kind === 'glyph') {
    const { entry } = subject;
    addLicense(result, entry.source, entry.license);
    for (const reading of entry.readings ?? []) {
      addLicense(result, reading.source, reading.license);
    }
    for (const component of entry.components ?? []) {
      addLicense(result, component.source, component.license);
    }
    for (const level of entry.levels ?? []) {
      addLicense(result, level.source, level.license);
    }
    for (const audio of entry.audio ?? []) {
      addLicense(result, audio.source, audio.license);
    }
    for (const sense of entry.senses ?? []) {
      addLicense(result, sense.source, sense.license);
      for (const example of sense.examples ?? []) {
        addLicense(result, example.source, example.license);
      }
    }
  } else {
    const { lexeme } = subject;
    for (const level of lexeme.levels ?? []) {
      addLicense(result, level.source, level.license);
    }
    for (const audio of lexeme.audio ?? []) {
      addLicense(result, audio.source, audio.license);
    }
    for (const sense of lexeme.senses ?? []) {
      addLicense(result, sense.source, sense.license);
      for (const example of sense.examples ?? []) {
        addLicense(result, example.source, example.license);
      }
    }
  }

  return [...result.values()];
};

const frequencyRank = (subject: DictionarySubject): number | undefined =>
  subject.kind === 'glyph' ? subject.entry.frequencyRank : subject.lexeme.frequencyRank;

const lexemeComponents = (subject: Extract<DictionarySubject, { kind: 'lexeme' }>) =>
  (subject.lexeme.glyphs ?? [])
    .filter((glyph): glyph is { glyph: string; position?: number } => Boolean(glyph.glyph))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((glyph): HanziComponentDto => ({
      glyph: glyph.glyph,
      role: 'glyph',
      position: String(glyph.position ?? 0),
      order: glyph.position ?? 0,
    }));

/**
 * Строит упорядоченный список карточек статьи.
 *
 * @remarks
 * Главный UX-инвариант: карточка появляется только при наличии данных.
 * Контекст меняет порядок (например, приход по пиньиню поднимает связи и
 * варианты), но не добавляет пустых секций.
 */
export const buildArticle = (
  subject: DictionarySubject,
  context: DictionaryArticleContext,
  historyVisitedAt?: string,
): DictionaryCard[] => {
  const cards: DictionaryCard[] = [];
  const senses =
    subject.kind === 'glyph'
      ? sortSenses(subject.entry.senses ?? [])
      : sortSenses(subject.lexeme.senses ?? []);
  const examples = collectExamples(senses);

  if (senses.length > 0) {
    cards.push({ kind: 'meanings', senses });
  }

  const rank = frequencyRank(subject);
  if (rank !== undefined && rank !== null) {
    cards.push({ kind: 'frequency', rank });
  }

  if (examples.length > 0) {
    cards.push({ kind: 'examples', examples });
  }

  if (subject.kind === 'glyph') {
    const { entry } = subject;
    const components = [...(entry.components ?? [])].sort(byOrder);
    if (components.length > 0) {
      cards.push({ kind: 'composition', components });
    }
    if (entry.graphicsAvailable) {
      cards.push({ kind: 'glyph', entry });
    }
    if ((entry.variants ?? []).length > 0) {
      cards.push({ kind: 'variants', variants: [...(entry.variants ?? [])] });
    }
    if ((entry.levels ?? []).length > 0) {
      cards.push({ kind: 'levels', levels: [...(entry.levels ?? [])] });
    }
    if ((entry.audio ?? []).length > 0) {
      cards.push({ kind: 'audio', audio: [...(entry.audio ?? [])] });
    }
  } else {
    const components = lexemeComponents(subject);
    if (components.length > 1) {
      cards.push({ kind: 'composition', components });
    }
    if ((subject.lexeme.levels ?? []).length > 0) {
      cards.push({ kind: 'levels', levels: [...(subject.lexeme.levels ?? [])] });
    }
    if ((subject.lexeme.audio ?? []).length > 0) {
      cards.push({ kind: 'audio', audio: [...(subject.lexeme.audio ?? [])] });
    }
  }

  const licenses = collectLicenseSources(subject);
  if (licenses.length > 0) {
    cards.push({ kind: 'license', sources: licenses });
  }

  if (historyVisitedAt) {
    cards.push({ kind: 'history', visitedAt: historyVisitedAt });
  }

  return applyContextOrder(cards, context);
};

/**
 * Меняет порядок карточек под контекст входа.
 *
 * @remarks
 * Пришли по пиньиню — выше связи/варианты; пришли по чипу состава — выше
 * «Иероглиф». Остальные карточки сохраняют базовый порядок.
 */
const applyContextOrder = (
  cards: DictionaryCard[],
  context: DictionaryArticleContext,
): DictionaryCard[] => {
  const priorities: Partial<Record<DictionaryCard['kind'], number>> = {};

  if (context.origin === 'search-pinyin') {
    priorities.variants = -1;
  }

  if (context.origin === 'component-link') {
    priorities.glyph = -2;
    priorities.composition = -1;
  }

  if (Object.keys(priorities).length === 0) {
    return cards;
  }

  return cards
    .map((card, index) => ({ card, index, priority: priorities[card.kind] ?? 0 }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map((item) => item.card);
};

/** Извлекает уровни для бейджей шапки. */
export const articleLevels = (subject: DictionarySubject): HanziLevelDto[] => {
  const levels =
    subject.kind === 'glyph' ? (subject.entry.levels ?? []) : (subject.lexeme.levels ?? []);
  return [...levels];
};
