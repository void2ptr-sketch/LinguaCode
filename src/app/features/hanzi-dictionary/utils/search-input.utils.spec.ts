import {
  buildSearchQueries,
  countHanziGraphemes,
  detectScript,
  normalizePinyinInput,
} from './search-input.utils';

describe('search-input.utils', () => {
  it('detects scripts', () => {
    expect(detectScript('   ')).toBe('empty');
    expect(detectScript('人')).toBe('hanzi');
    expect(detectScript('ren')).toBe('latin');
    expect(detectScript('rén')).toBe('latin');
    expect(detectScript('человек')).toBe('cyrillic');
    expect(detectScript('123')).toBe('other');
  });

  it('counts hanzi graphemes', () => {
    expect(countHanziGraphemes('你好abc')).toBe(2);
    expect(countHanziGraphemes('abc')).toBe(0);
  });

  it('normalises numbered pinyin to tone marks', () => {
    expect(normalizePinyinInput('ma1')).toBe('mā');
    expect(normalizePinyinInput('ren2')).toBe('rén');
    expect(normalizePinyinInput('nv3')).toBe('nǚ');
    expect(normalizePinyinInput('  REN  ')).toBe('ren');
  });

  it('builds tone-marked and toneless queries for latin input', () => {
    expect(buildSearchQueries('ma1', 'auto')).toEqual({
      script: 'latin',
      queries: ['mā', 'ma'],
    });
  });

  it('keeps a single query for hanzi input', () => {
    expect(buildSearchQueries('你好', 'auto')).toEqual({
      script: 'hanzi',
      queries: ['你好'],
    });
  });

  it('returns no queries for cyrillic input', () => {
    expect(buildSearchQueries('человек', 'auto')).toEqual({
      script: 'cyrillic',
      queries: [],
    });
  });

  it('forces glyph/definition mode queries', () => {
    expect(buildSearchQueries(' ren ', 'glyph')).toEqual({
      script: 'latin',
      queries: ['ren'],
    });
    expect(buildSearchQueries('человек', 'definition')).toEqual({
      script: 'cyrillic',
      queries: ['человек'],
    });
  });
});
