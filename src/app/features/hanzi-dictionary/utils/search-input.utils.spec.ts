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

  it('builds a normalised palladius query for cyrillic input', () => {
    expect(buildSearchQueries('ни хао', 'auto')).toEqual({
      script: 'cyrillic',
      queries: ['ни хао'],
    });
    expect(buildSearchQueries('Ни Хао', 'pinyin')).toEqual({
      script: 'cyrillic',
      queries: ['ни хао'],
    });
    expect(buildSearchQueries('чжё', 'auto')).toEqual({
      script: 'cyrillic',
      queries: ['чже'],
    });
  });

  it('keeps unspaced cyrillic input and does not add variants', () => {
    expect(buildSearchQueries('нихао', 'auto')).toEqual({
      script: 'cyrillic',
      queries: ['нихао'],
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
    expect(buildSearchQueries('ни хао', 'glyph')).toEqual({
      script: 'cyrillic',
      queries: [],
    });
  });
});
