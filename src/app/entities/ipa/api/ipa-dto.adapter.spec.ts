import {
  adaptCoverageRow,
  adaptSegmentRow,
  adaptVowelPivotRow,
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
});
