import { TestBed } from '@angular/core/testing';

import { HanziEntryApiService, HanziLexiconApiService } from '../../../entities/chinese/api';
import type {
  HanziLexemeSearchQuery,
  HanziLexemeSearchResult,
  HanziSearchResult,
} from '../../../entities/chinese/model';
import { DictionaryStore } from './dictionary-store';

const emptyGlyphs: HanziSearchResult = {
  items: [],
  page: 0,
  pageSize: 50,
  total: 0,
  sort: 'frequency',
};

const lexemePage = (
  items: HanziLexemeSearchResult['items'],
  total = items.length,
  page = 0,
): HanziLexemeSearchResult => ({ items, total, page, pageSize: 50, sort: 'frequency' });

describe('DictionaryStore', () => {
  let store: DictionaryStore;
  const lexiconApi = {
    searchGlyphs: vi.fn<(params: unknown) => Promise<HanziSearchResult>>(),
    searchLexemes: vi.fn<(params: HanziLexemeSearchQuery) => Promise<HanziLexemeSearchResult>>(),
    getLexeme: vi.fn(),
    getRadicals: vi.fn(),
    getReferenceSystems: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    lexiconApi.searchGlyphs.mockResolvedValue(emptyGlyphs);
    lexiconApi.searchLexemes.mockResolvedValue(lexemePage([]));

    TestBed.configureTestingModule({
      providers: [
        DictionaryStore,
        { provide: HanziLexiconApiService, useValue: lexiconApi },
        { provide: HanziEntryApiService, useValue: { getEntry: vi.fn() } },
      ],
    });
    store = TestBed.inject(DictionaryStore);
  });

  it('searches words by the single glyph in their composition', async () => {
    lexiconApi.searchLexemes.mockResolvedValue(
      lexemePage([
        { id: 'l2', text: '撒娇', frequencyRank: 5400 },
        { id: 'l1', text: '撒谎', frequencyRank: 3120 },
      ]),
    );

    await store.search('撒', 'auto');

    expect(lexiconApi.searchLexemes).toHaveBeenCalledWith({
      glyph: '撒',
      sort: 'frequency',
      page: 0,
      pageSize: 50,
    });
    expect(store.searchState().lexemes.map((item) => item.text)).toEqual(['撒谎', '撒娇']);
    expect(store.searchState().totalLexemes).toBe(2);
  });

  it('uses contains match for multi-character hanzi queries', async () => {
    await store.search('撒旦', 'auto');

    expect(lexiconApi.searchLexemes).toHaveBeenCalledWith({
      text: '撒旦',
      match: 'contains',
      sort: 'frequency',
      page: 0,
      pageSize: 50,
    });
  });

  it('uses pinyin match and de-duplicates by text', async () => {
    lexiconApi.searchLexemes
      .mockResolvedValueOnce(lexemePage([{ id: 'l1', text: '撒谎', frequencyRank: 3120 }], 1))
      .mockResolvedValueOnce(lexemePage([{ id: 'l1', text: '撒谎', frequencyRank: 3120 }], 1));

    await store.search('sāhuǎng', 'auto');

    expect(lexiconApi.searchLexemes).toHaveBeenCalledWith(
      expect.objectContaining({ match: 'pinyin' }),
    );
    expect(store.searchState().lexemes).toHaveLength(1);
    expect(store.searchState().totalLexemes).toBe(1);
  });

  it('uses palladius match for cyrillic input and skips glyph search', async () => {
    lexiconApi.searchLexemes.mockResolvedValue(
      lexemePage(
        [
          {
            id: 'l1',
            text: '你好',
            pinyin: 'nǐ hǎo',
            palladius: 'ни хао',
            frequencyRank: 10,
          },
        ],
        1,
      ),
    );

    await store.search('Ни Хао', 'auto');

    expect(lexiconApi.searchGlyphs).not.toHaveBeenCalled();
    expect(lexiconApi.searchLexemes).toHaveBeenCalledWith({
      text: 'ни хао',
      match: 'palladius',
      sort: 'frequency',
      page: 0,
      pageSize: 50,
    });
    expect(store.searchState().lexemes).toHaveLength(1);
    expect(store.palladiusQuery()).toBe(true);
  });

  it('keeps palladius match when loading more lexemes', async () => {
    lexiconApi.searchLexemes
      .mockResolvedValueOnce(lexemePage([{ id: 'l1', text: '你好', frequencyRank: 10 }], 2))
      .mockResolvedValueOnce(lexemePage([{ id: 'l2', text: '你们好', frequencyRank: 20 }], 2, 1));

    await store.search('ни хао', 'auto');
    await store.loadMoreLexemes();

    expect(lexiconApi.searchLexemes).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: 'ни хао', match: 'palladius', page: 1 }),
    );
  });

  it('appends the next lexeme page and keeps frequency order', async () => {
    lexiconApi.searchLexemes
      .mockResolvedValueOnce(
        lexemePage(
          [
            { id: 'l1', text: '撒谎', frequencyRank: 3120 },
            { id: 'l2', text: '撒娇', frequencyRank: 5400 },
          ],
          3,
        ),
      )
      .mockResolvedValueOnce(lexemePage([{ id: 'l3', text: '撒旦', frequencyRank: 4100 }], 3, 1));

    await store.search('撒', 'auto');
    expect(store.hasMoreLexemes()).toBe(true);

    await store.loadMoreLexemes();

    expect(store.searchState().lexemes.map((item) => item.text)).toEqual(['撒谎', '撒旦', '撒娇']);
    expect(store.searchState().lexemePage).toBe(1);
    expect(store.hasMoreLexemes()).toBe(false);
  });
});
