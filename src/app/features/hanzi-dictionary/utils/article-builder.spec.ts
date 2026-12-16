import type { HanziEntryDto, HanziLexemeDto } from '../../../entities/chinese/model';
import type { DictionarySubject } from '../types/dictionary-article.types';
import { articleLevels, buildArticle, collectLicenseSources } from './article-builder';

const entry: HanziEntryDto = {
  glyph: '人',
  graphicsAvailable: true,
  senses: [
    { senseOrder: 2, definitionRu: 'другой', source: 'src', license: 'l2' },
    { senseOrder: 1, definitionRu: 'человек', source: 'src', license: 'l1' },
  ],
  components: [{ glyph: '人', role: 'radical', order: 1 }],
  variants: [{ glyph: '亻' }],
  levels: [{ system: 'HSK', level: '1' }],
  audio: [{ url: '/a.mp3', source: 'tts', license: 'l3' }],
};

const lexeme: HanziLexemeDto = {
  id: 'l1',
  text: '你好',
  glyphs: [
    { glyph: '好', position: 2 },
    { glyph: '你', position: 1 },
  ],
  levels: [{ system: 'HSK', level: '1' }],
  senses: [{ senseOrder: 1, definitionRu: 'привет' }],
};

const glyphSubject: DictionarySubject = { kind: 'glyph', entry };
const lexemeSubject: DictionarySubject = { kind: 'lexeme', lexeme };

describe('article-builder', () => {
  it('omits cards without data', () => {
    const cards = buildArticle(
      { kind: 'glyph', entry: { glyph: '一' } },
      { origin: 'search-glyph' },
    );
    expect(cards).toEqual([]);
  });

  it('sorts senses by senseOrder and examples by order', () => {
    const subject: DictionarySubject = {
      kind: 'glyph',
      entry: {
        senses: [
          { senseOrder: 2, examples: [{ order: 2, textZh: 'b' }] },
          { senseOrder: 1, examples: [{ order: 1, textZh: 'a' }] },
        ],
      },
    };

    const cards = buildArticle(subject, { origin: 'search-glyph' });
    const meanings = cards.find((card) => card.kind === 'meanings');
    const examples = cards.find((card) => card.kind === 'examples');

    expect(meanings).toEqual({
      kind: 'meanings',
      senses: [
        { senseOrder: 1, examples: [{ order: 1, textZh: 'a' }] },
        { senseOrder: 2, examples: [{ order: 2, textZh: 'b' }] },
      ],
    });
    expect(examples).toEqual({
      kind: 'examples',
      examples: [
        { order: 1, textZh: 'a' },
        { order: 2, textZh: 'b' },
      ],
    });
  });

  it('builds glyph cards from real fields', () => {
    const kinds = buildArticle(glyphSubject, { origin: 'search-glyph' }).map((card) => card.kind);
    expect(kinds).toEqual([
      'meanings',
      'composition',
      'glyph',
      'variants',
      'levels',
      'audio',
      'license',
    ]);
  });

  it('does not render the glyph card when graphics are unavailable', () => {
    const kinds = buildArticle(
      { kind: 'glyph', entry: { glyph: '人', graphicsAvailable: false } },
      { origin: 'search-glyph' },
    ).map((card) => card.kind);
    expect(kinds).not.toContain('glyph');
  });

  it('builds lexeme composition from glyphs sorted by position', () => {
    const cards = buildArticle(lexemeSubject, { origin: 'search-glyph' });
    const composition = cards.find((card) => card.kind === 'composition');
    expect(composition).toEqual({
      kind: 'composition',
      components: [
        { glyph: '你', role: 'glyph', position: '1', order: 1 },
        { glyph: '好', role: 'glyph', position: '2', order: 2 },
      ],
    });
  });

  it('raises variants for pinyin context', () => {
    const kinds = buildArticle(glyphSubject, { origin: 'search-pinyin' }).map((card) => card.kind);
    expect(kinds[0]).toBe('variants');
  });

  it('raises glyph for component context', () => {
    const kinds = buildArticle(glyphSubject, { origin: 'component-link' }).map((card) => card.kind);
    expect(kinds[0]).toBe('glyph');
  });

  it('places frequency card after meanings and before levels', () => {
    const subject: DictionarySubject = {
      kind: 'glyph',
      entry: {
        glyph: '人',
        frequencyRank: 141,
        senses: [{ definitionRu: 'человек' }],
        levels: [{ system: 'HSK', level: '1' }],
      },
    };

    const cards = buildArticle(subject, { origin: 'search-glyph' });
    const kinds = cards.map((card) => card.kind);

    expect(cards.find((card) => card.kind === 'frequency')).toEqual({
      kind: 'frequency',
      rank: 141,
    });
    expect(kinds.indexOf('frequency')).toBeGreaterThan(kinds.indexOf('meanings'));
    expect(kinds.indexOf('frequency')).toBeLessThan(kinds.indexOf('levels'));
  });

  it('adds history card when visitedAt is present', () => {
    const cards = buildArticle(lexemeSubject, { origin: 'history' }, '2026-12-13T10:00:00.000Z');
    expect(cards.at(-1)).toEqual({ kind: 'history', visitedAt: '2026-12-13T10:00:00.000Z' });
  });

  it('collects and deduplicates license sources', () => {
    expect(collectLicenseSources(glyphSubject)).toEqual([
      { source: 'tts', license: 'l3' },
      { source: 'src', license: 'l2' },
      { source: 'src', license: 'l1' },
    ]);
  });

  it('returns article levels', () => {
    expect(articleLevels(glyphSubject)).toEqual([{ system: 'HSK', level: '1' }]);
    expect(articleLevels(lexemeSubject)).toEqual([{ system: 'HSK', level: '1' }]);
  });
});
