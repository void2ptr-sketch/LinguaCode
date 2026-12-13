import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HANZI_TOKENIZE_TOO_LONG, HanziLexiconApiService } from './hanzi-lexicon-api.service';

describe('HanziLexiconApiService', () => {
  let service: HanziLexiconApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(HanziLexiconApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('searches glyphs with filters and normalises the flat response', async () => {
    const promise = service.searchGlyphs({
      query: ' ren ',
      scheme: 'pinyin',
      level: 'HSK1',
      page: 2,
      pageSize: 25,
      sort: 'score',
    });

    const request = httpMock.expectOne((req) => req.url.endsWith('/hanzi/search'));
    expect(request.request.headers.get('Cache-Control')).toBe('no-cache');
    expect(request.request.params.get('query')).toBe('ren');
    expect(request.request.params.get('scheme')).toBe('pinyin');
    expect(request.request.params.get('level')).toBe('HSK1');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('25');
    expect(request.request.params.get('sort')).toBe('score');

    request.flush({ items: [{ glyph: '人' }], page: 2, pageSize: 25, total: 51, sort: 'score' });

    await expect(promise).resolves.toEqual({
      items: [{ glyph: '人' }],
      page: 2,
      pageSize: 25,
      total: 51,
      sort: 'score',
    });
  });

  it('normalises a search response with missing fields', async () => {
    const promise = service.searchGlyphs({});
    httpMock.expectOne((req) => req.url.endsWith('/hanzi/search')).flush({});

    await expect(promise).resolves.toEqual({
      items: [],
      page: 0,
      pageSize: 0,
      total: 0,
      sort: null,
    });
  });

  it('returns an empty lexeme result for a blank query', async () => {
    await expect(service.searchLexemes({ text: '  ' })).resolves.toEqual({
      items: [],
      total: 0,
      page: 0,
      pageSize: 0,
      sort: null,
    });
    httpMock.expectNone((req) => req.url.endsWith('/hanzi/lexeme'));
  });

  it('searches lexemes with match/sort/pagination and normalises the page', async () => {
    const promise = service.searchLexemes({
      text: '撒',
      match: 'contains',
      sort: 'frequency',
      page: 0,
      pageSize: 50,
    });
    const request = httpMock.expectOne(
      (req) => req.url.endsWith('/hanzi/lexeme') && req.method === 'GET',
    );
    expect(request.request.headers.get('Cache-Control')).toBe('no-cache');
    expect(request.request.params.get('text')).toBe('撒');
    expect(request.request.params.get('match')).toBe('contains');
    expect(request.request.params.get('sort')).toBe('frequency');
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('pageSize')).toBe('50');
    request.flush({
      data: [{ id: 'l1', text: '撒谎', frequencyRank: 3120 }],
      total: 1,
      page: 0,
      pageSize: 50,
      sort: 'frequency',
    });

    await expect(promise).resolves.toEqual({
      items: [{ id: 'l1', text: '撒谎', frequencyRank: 3120 }],
      total: 1,
      page: 0,
      pageSize: 50,
      sort: 'frequency',
    });
  });

  it('searches lexemes by glyph in their composition', async () => {
    const promise = service.searchLexemes({ glyph: '撒', sort: 'frequency', pageSize: 50 });
    const request = httpMock.expectOne(
      (req) => req.url.endsWith('/hanzi/lexeme') && req.method === 'GET',
    );
    expect(request.request.params.get('glyph')).toBe('撒');
    expect(request.request.params.get('text')).toBeNull();
    request.flush({ data: [], total: 0, page: 0, pageSize: 50, sort: 'frequency' });

    await expect(promise).resolves.toEqual({
      items: [],
      total: 0,
      page: 0,
      pageSize: 50,
      sort: 'frequency',
    });
  });

  it('loads a lexeme and maps 404 to null', async () => {
    const found = service.getLexeme('l1');
    httpMock
      .expectOne((req) => req.url.endsWith('/hanzi/lexeme/l1'))
      .flush({
        data: { id: 'l1', text: '你好' },
      });
    await expect(found).resolves.toEqual({ id: 'l1', text: '你好' });

    const missing = service.getLexeme('missing');
    httpMock
      .expectOne((req) => req.url.endsWith('/hanzi/lexeme/missing'))
      .flush('not found', { status: 404, statusText: 'Not Found' });
    await expect(missing).resolves.toBeNull();
  });

  it('tokenizes text with lexeme expansion', async () => {
    const promise = service.tokenize('你好世界');
    const request = httpMock.expectOne((req) => req.url.endsWith('/hanzi/tokenize'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      text: '你好世界',
      expand: ['lexeme'],
    });
    request.flush({ tokens: [{ text: '你好', lexemeId: 'l1' }, { text: '世界' }] });

    await expect(promise).resolves.toEqual({
      tokens: [{ text: '你好', lexemeId: 'l1' }, { text: '世界' }],
    });
  });

  it('rejects text longer than 2000 graphemes without a request', async () => {
    const longText = '人'.repeat(2001);
    await expect(service.tokenize(longText)).rejects.toThrow(HANZI_TOKENIZE_TOO_LONG);
    httpMock.expectNone((req) => req.url.endsWith('/hanzi/tokenize'));
  });

  it('loads radicals and reference systems', async () => {
    const radicals = service.getRadicals();
    httpMock
      .expectOne((req) => req.url.endsWith('/hanzi/radicals'))
      .flush({ data: [{ number: 1, glyph: '一' }], total: 214 });
    await expect(radicals).resolves.toEqual([{ number: 1, glyph: '一' }]);

    const systems = service.getReferenceSystems();
    httpMock
      .expectOne((req) => req.url.endsWith('/hanzi/reference-systems'))
      .flush({ systems: [{ code: 'HSK', version: '3.0', levels: [{ level: '1' }] }] });
    await expect(systems).resolves.toEqual([
      { code: 'HSK', version: '3.0', levels: [{ level: '1' }] },
    ]);
  });
});
