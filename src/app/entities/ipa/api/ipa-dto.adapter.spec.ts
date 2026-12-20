import {
  adaptCheckRow,
  adaptConsonantGridRow,
  adaptConsonantPivotRow,
  adaptCoverageRow,
  adaptGlyphRow,
  adaptNonpulmonicRow,
  adaptOtherSymbolRow,
  adaptOrthographyReportRow,
  adaptPhonemeRow,
  adaptSegmentRow,
  adaptSuprasegmentalRow,
  adaptVowelGridRow,
  adaptVowelPivotRow,
  ipaBoolean,
  ipaNumber,
  ipaText,
  unwrapIpaList,
} from './ipa-dto.adapter';

describe('ipa-dto.adapter', () => {
  it('unwraps { data, total } and defaults missing payloads to []', () => {
    expect(unwrapIpaList({ data: [1, 2], total: 5 })).toEqual({ items: [1, 2], total: 5 });
    expect(unwrapIpaList({ total: 0 })).toEqual({ items: [], total: 0 });
    expect(unwrapIpaList(undefined)).toEqual({ items: [], total: 0 });
    expect(unwrapIpaList(null)).toEqual({ items: [], total: 0 });
  });

  it('falls back to data.length when total is missing', () => {
    expect(unwrapIpaList({ data: ['a', 'b'] })).toEqual({ items: ['a', 'b'], total: 2 });
  });

  it('trims strings but keeps combining marks intact', () => {
    const combining = 'a\u0303';
    expect(ipaText(`  ${combining}  `)).toBe(combining);
    expect(ipaText(null)).toBe('');
    expect(ipaText(42)).toBe('');
  });

  it('normalises numbers and rejects non-finite values', () => {
    expect(ipaNumber(301)).toBe(301);
    expect(ipaNumber(Number.NaN)).toBeNull();
    expect(ipaNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(ipaNumber('301')).toBeNull();
    expect(ipaNumber(undefined)).toBeNull();
  });

  it('coerces boolean values strictly', () => {
    expect(ipaBoolean(true)).toBe(true);
    expect(ipaBoolean(false)).toBe(false);
    expect(ipaBoolean(1)).toBe(false);
    expect(ipaBoolean('true')).toBe(false);
    expect(ipaBoolean(null)).toBe(false);
    expect(ipaBoolean(undefined)).toBe(false);
  });

  it('adapts a vowel pivot row with empty fallbacks', () => {
    const row = adaptVowelPivotRow({
      rowOrder: 2,
      height: ' Верхний ',
      frontUnr: 'i',
    });

    expect(row.rowOrder).toBe(2);
    expect(row.height).toBe('Верхний');
    expect(row.frontUnr).toBe('i');
    expect(row.backRnd).toBe('');
  });

  it('adapts a vowel pivot row with zero rowOrder fallback', () => {
    const row = adaptVowelPivotRow({});
    expect(row.rowOrder).toBe(0);
  });

  it('adapts a segment row and coerces inInventory to boolean', () => {
    expect(adaptSegmentRow({ seq: 1, symbol: 'ʃ', inInventory: true })).toEqual({
      seq: 1,
      symbol: 'ʃ',
      inInventory: true,
    });
    expect(adaptSegmentRow({ symbol: 'ʧ' }).inInventory).toBe(false);
    expect(adaptSegmentRow({ symbol: 'ʧ' }).seq).toBe(0);
  });

  it('adapts coverage rows with zero defaults', () => {
    expect(adaptCoverageRow({ glyph: 'a' })).toEqual({
      glyph: 'a',
      letterClass: '',
      usedTimes: 0,
    });
  });

  it('adapts consonant pivot rows', () => {
    const row = adaptConsonantPivotRow({ manner: 'Plosive' });
    expect(row.manner).toBe('Plosive');
    expect(row.bilabialVl).toBe('');
    expect(row.rowOrder).toBe(0);
  });

  it('adapts consonant grid rows', () => {
    const row = adaptConsonantGridRow({ ipa: 'p', manner: 'Plosive' });
    expect(row.ipa).toBe('p');
    expect(row.manner).toBe('Plosive');
    expect(row.xsampa).toBe('');
  });

  it('adapts vowel grid rows', () => {
    const row = adaptVowelGridRow({ ipa: 'i', height: 'Close' });
    expect(row.ipa).toBe('i');
    expect(row.height).toBe('Close');
    expect(row.ipaNumber).toBeNull();
  });

  it('adapts other symbol rows', () => {
    const row = adaptOtherSymbolRow({ ipa: "'" });
    expect(row.ipa).toBe("'");
    expect(row.manner).toBe('');
  });

  it('adapts nonpulmonic rows', () => {
    const row = adaptNonpulmonicRow({ ipa: 'ʔ' });
    expect(row.ipa).toBe('ʔ');
    expect(row.place).toBe('');
  });

  it('adapts suprasegmental rows', () => {
    const row = adaptSuprasegmentalRow({ ipa: 'ˈ', phonemeType: 'stress' });
    expect(row.ipa).toBe('ˈ');
    expect(row.phonemeType).toBe('stress');
    expect(row.tonalValue).toBe('');
  });

  it('adapts phoneme rows', () => {
    const row = adaptPhonemeRow({ ipa: 'ʃ', phonemeType: 'consonant' });
    expect(row.ipa).toBe('ʃ');
    expect(row.phonemeType).toBe('consonant');
    expect(row.nasalization).toBe('');
  });

  it('adapts glyph rows', () => {
    const row = adaptGlyphRow({ glyph: 'a', letterClass: 'letter' });
    expect(row.glyph).toBe('a');
    expect(row.letterClass).toBe('letter');
  });

  it('adapts check rows', () => {
    const row = adaptCheckRow({ langBcp47: 'en', ipa: 'ʃiːp' });
    expect(row.langBcp47).toBe('en');
    expect(row.ipa).toBe('ʃiːp');
    expect(row.phonemeId).toBeNull();
  });

  it('adapts orthography report rows with zero defaults', () => {
    const row = adaptOrthographyReportRow({ langBcp47: 'en' });
    expect(row.langBcp47).toBe('en');
    expect(row.total).toBe(0);
    expect(row.exact).toBe(0);
    expect(row.wellFormedPct).toBe(0);
  });
});
