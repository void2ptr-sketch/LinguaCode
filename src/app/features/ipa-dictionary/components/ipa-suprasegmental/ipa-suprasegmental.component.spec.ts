import { describeTone, extractToneDigits } from './ipa-suprasegmental.component';

describe('tone helpers', () => {
  it('extracts Chao tone letters', () => {
    expect(extractToneDigits('˥˩')).toEqual([5, 1]);
    expect(extractToneDigits('˧')).toEqual([3]);
  });

  it('extracts numeric tone values', () => {
    expect(extractToneDigits('214')).toEqual([2, 1, 4]);
    expect(extractToneDigits('55')).toEqual([5, 5]);
  });

  it('ignores non-tone characters', () => {
    expect(extractToneDigits('ˈabc')).toEqual([]);
  });

  it('describes flat, rising and falling contours', () => {
    expect(describeTone('˧˧')).toBe('ровный');
    expect(describeTone('13')).toBe('восходящий');
    expect(describeTone('51')).toBe('нисходящий');
    expect(describeTone('')).toBe('ровный');
  });
});
