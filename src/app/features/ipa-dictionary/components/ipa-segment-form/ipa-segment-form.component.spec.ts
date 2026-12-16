import { normalizeIpaSegmentInput } from './ipa-segment-form.component';

describe('normalizeIpaSegmentInput', () => {
  it('trims plain input', () => {
    expect(normalizeIpaSegmentInput('  ʃiːp  ')).toBe('ʃiːp');
  });

  it('strips square brackets', () => {
    expect(normalizeIpaSegmentInput('[ˈʃiːp]')).toBe('ˈʃiːp');
  });

  it('strips slash brackets', () => {
    expect(normalizeIpaSegmentInput('/ʃiːp/')).toBe('ʃiːp');
  });

  it('strips brackets with inner spaces', () => {
    expect(normalizeIpaSegmentInput('[ ʃiːp ]')).toBe('ʃiːp');
  });

  it('returns an empty string for blank input', () => {
    expect(normalizeIpaSegmentInput('   ')).toBe('');
    expect(normalizeIpaSegmentInput('[]')).toBe('');
  });
});
