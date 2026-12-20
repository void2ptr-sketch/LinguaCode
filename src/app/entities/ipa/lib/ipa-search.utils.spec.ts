import {
  findIpaTerm,
  matchesIpaQuery,
  resolveIpaSynonyms,
  searchIpaTerms,
} from './ipa-search.utils';

describe('ipa-search.utils', () => {
  it('resolves everyday queries to symbols and terms', () => {
    expect(resolveIpaSynonyms('звук th')).toContain('θ');
    expect(resolveIpaSynonyms('верхний гласный')).toContain('height');
    expect(resolveIpaSynonyms('  МЯГКОЕ Ш ')).toContain('ɕ');
  });

  it('returns an empty list for unknown queries', () => {
    expect(resolveIpaSynonyms('совершенно неизвестный запрос')).toEqual([]);
    expect(resolveIpaSynonyms('')).toEqual([]);
  });

  it('resolves partial matches in synonym keys', () => {
    // 'гласный' should partially match 'верхний гласный' and return its values
    const result = resolveIpaSynonyms('гласный');
    expect(result.length).toBeGreaterThan(0);
  });

  it('matches a symbol directly and through synonyms', () => {
    expect(matchesIpaQuery('θ', 'θ')).toBe(true);
    expect(matchesIpaQuery('θ фрикативный', 'звук th')).toBe(true);
    expect(matchesIpaQuery('i верхний', 'верхний гласный')).toBe(true);
    expect(matchesIpaQuery('p', 'верхний гласный')).toBe(false);
    expect(matchesIpaQuery('что угодно', '')).toBe(true);
  });

  it('searches the glossary by synonym', () => {
    const results = searchIpaTerms('мягкое ш');
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((term) => term.definition.toLowerCase().includes('фрикатив'))).toBe(true);
  });

  it('returns the full glossary for an empty query', () => {
    expect(searchIpaTerms('').length).toBeGreaterThan(5);
  });

  it('finds a term by id and returns null for unknown ids', () => {
    expect(findIpaTerm('height')?.term).toBe('Подъём');
    expect(findIpaTerm('missing')).toBeNull();
    expect(findIpaTerm(null)).toBeNull();
  });
});
