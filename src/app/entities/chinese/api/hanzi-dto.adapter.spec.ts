import type {
  HanziEntryBatchResponse,
  HanziLexemeSearch,
  HanziLicenseResponseList,
  HanziReferenceSystemsResponse,
  HanziSearchResponse,
  HanziTokenizeResponse,
} from '../../../shared/api/generated/models';
import {
  normalizeEntryBatchResponse,
  normalizeLexemeSearchResponse,
  normalizeSearchResponse,
  normalizeTokenizeResponse,
  toLicenses,
  toRadicals,
  toReferenceSystems,
  unwrapData,
  unwrapDataList,
  unwrapItems,
  unwrapSystems,
} from './hanzi-dto.adapter';

describe('hanzi-dto.adapter', () => {
  it('unwraps { data } and falls back to null', () => {
    expect(unwrapData({ data: { glyph: '人' } })).toEqual({ glyph: '人' });
    expect(unwrapData({})).toBeNull();
    expect(unwrapData(null)).toBeNull();
  });

  it('unwraps { data, total } and defaults missing arrays to []', () => {
    expect(unwrapDataList({ data: [1, 2], total: 2 })).toEqual([1, 2]);
    expect(unwrapDataList({ total: 0 })).toEqual([]);
  });

  it('unwraps { items } and defaults to []', () => {
    expect(unwrapItems({ items: ['a'] })).toEqual(['a']);
    expect(unwrapItems(undefined)).toEqual([]);
  });

  it('unwraps { systems } and defaults to []', () => {
    expect(unwrapSystems({ systems: ['HSK'] })).toEqual(['HSK']);
    expect(unwrapSystems({})).toEqual([]);
  });

  it('unwraps nested { data: { systems } }', () => {
    expect(unwrapSystems({ data: { systems: ['HSK'] } })).toEqual(['HSK']);
    expect(unwrapSystems({ data: {} })).toEqual([]);
  });

  it('normalises the flat search response', () => {
    const response: HanziSearchResponse = {
      items: [{ glyph: '人' }],
      page: 1,
      pageSize: 50,
      total: 120,
      sort: 'frequency',
    };

    expect(normalizeSearchResponse(response)).toEqual({
      items: [{ glyph: '人' }],
      page: 1,
      pageSize: 50,
      total: 120,
      sort: 'frequency',
    });
  });

  it('normalises the search response wrapped in { data }', () => {
    const response = {
      data: {
        items: [{ glyph: '衣' }],
        page: 0,
        pageSize: 50,
        total: 1,
        sort: 'frequency',
      },
    };

    expect(normalizeSearchResponse(response)).toEqual({
      items: [{ glyph: '衣' }],
      page: 0,
      pageSize: 50,
      total: 1,
      sort: 'frequency',
    });
  });

  it('normalises the search response with defaults', () => {
    expect(normalizeSearchResponse(undefined)).toEqual({
      items: [],
      page: 0,
      pageSize: 0,
      total: 0,
      sort: null,
    });
  });

  it('normalises the lexeme search response', () => {
    const response: HanziLexemeSearch = {
      data: [{ id: 'l1', text: '撒谎', frequencyRank: 3120 }],
      total: 42,
      page: 0,
      pageSize: 50,
      sort: 'frequency',
    };
    expect(normalizeLexemeSearchResponse(response)).toEqual({
      items: [{ id: 'l1', text: '撒谎', frequencyRank: 3120 }],
      total: 42,
      page: 0,
      pageSize: 50,
      sort: 'frequency',
    });
    expect(normalizeLexemeSearchResponse({})).toEqual({
      items: [],
      total: 0,
      page: 0,
      pageSize: 0,
      sort: null,
    });
  });

  it('normalises the entry batch response', () => {
    const response: HanziEntryBatchResponse = {
      data: { items: { 人: { glyph: '人' } }, order: ['人'], missing: ['未'] },
    };

    expect(normalizeEntryBatchResponse(response)).toEqual({
      items: { 人: { glyph: '人' } },
      order: ['人'],
      missing: ['未'],
    });
  });

  it('normalises the entry batch response with defaults', () => {
    expect(normalizeEntryBatchResponse({})).toEqual({ items: {}, order: [], missing: [] });
  });

  it('normalises the tokenize response', () => {
    const response: HanziTokenizeResponse = { tokens: [{ text: '你' }] };
    expect(normalizeTokenizeResponse(response)).toEqual({ tokens: [{ text: '你' }] });
    expect(normalizeTokenizeResponse({})).toEqual({ tokens: [] });
  });

  it('unwraps license, radical and reference-system lists', () => {
    const licenses: HanziLicenseResponseList = {
      data: [{ source: 'CC-CEDICT', license: 'CC BY-SA 4.0' }],
      total: 1,
    };
    expect(toLicenses(licenses)).toEqual([{ source: 'CC-CEDICT', license: 'CC BY-SA 4.0' }]);

    expect(toRadicals({ data: [{ number: 1, glyph: '一' }], total: 1 })).toEqual([
      { number: 1, glyph: '一' },
    ]);

    const systems: HanziReferenceSystemsResponse = {
      systems: [{ code: 'HSK', version: '3.0', levels: [] }],
    };
    expect(toReferenceSystems(systems)).toEqual([{ code: 'HSK', version: '3.0', levels: [] }]);
  });
});
