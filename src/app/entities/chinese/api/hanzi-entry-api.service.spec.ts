import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HanziEntryApiService } from './hanzi-entry-api.service';

const API_ENTRY_URL = '/api/v1/hanzi/entry';

describe('HanziEntryApiService', () => {
  let service: HanziEntryApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(HanziEntryApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  const expectGet = (urlPart: string): TestRequest =>
    httpMock.expectOne((request) => request.url.includes(urlPart) && request.method === 'GET');

  it('loads and unwraps a single entry', async () => {
    const promise = service.getEntry('人');
    expectGet(`${API_ENTRY_URL}/`).flush({ data: { glyph: '人', strokeCount: 2 } });

    await expect(promise).resolves.toEqual({ glyph: '人', strokeCount: 2 });
  });

  it('returns null for an empty glyph without a request', async () => {
    await expect(service.getEntry('   ')).resolves.toBeNull();
    httpMock.expectNone((request) => request.url.includes(API_ENTRY_URL));
  });

  it('returns null on 404', async () => {
    const promise = service.getEntry('未');
    expectGet(`${API_ENTRY_URL}/`).flush('not found', { status: 404, statusText: 'Not Found' });

    await expect(promise).resolves.toBeNull();
  });

  it('returns null on HANZI_INVALID_GLYPH', async () => {
    const promise = service.getEntry('?');
    expectGet(`${API_ENTRY_URL}/`).flush(
      { code: 'HANZI_INVALID_GLYPH' },
      { status: 400, statusText: 'Bad Request' },
    );

    await expect(promise).resolves.toBeNull();
  });

  it('rethrows transport errors', async () => {
    const promise = service.getEntry('人');
    expectGet(`${API_ENTRY_URL}/`).flush('boom', {
      status: 500,
      statusText: 'Internal Server Error',
    });

    await expect(promise).rejects.toMatchObject({ status: 500 });
  });

  it('deduplicates and batches glyphs', async () => {
    const promise = service.getEntriesBatch(['人', '人', '未', ' '], ['senses']);
    const request = httpMock.expectOne(
      (req) => req.url.includes(`${API_ENTRY_URL}/batch`) && req.method === 'POST',
    );
    expect(request.request.body).toEqual({ glyphs: ['人', '未'], include: ['senses'] });
    request.flush({
      data: { items: { 人: { glyph: '人' } }, order: ['人'], missing: ['未'] },
    });

    await expect(promise).resolves.toEqual({
      items: { 人: { glyph: '人' } },
      order: ['人'],
      missing: ['未'],
    });
  });

  it('loads components with depth and unwraps { items }', async () => {
    const promise = service.getComponents('人', 3);
    const request = httpMock.expectOne(
      (req) => req.url.includes(`${API_ENTRY_URL}/`) && req.url.endsWith('/components'),
    );
    expect(request.request.params.get('depth')).toBe('3');
    request.flush({ items: [{ glyph: '人', role: 'radical' }] });

    await expect(promise).resolves.toEqual([{ glyph: '人', role: 'radical' }]);
  });

  it('loads variants, relations and audio from { items }', async () => {
    const variants = service.getVariants('人');
    httpMock.expectOne((req) => req.url.endsWith('/variants')).flush({ items: [{ glyph: '亻' }] });
    await expect(variants).resolves.toEqual([{ glyph: '亻' }]);

    const relations = service.getRelations('人', 'phonetic');
    const relationsRequest = httpMock.expectOne((req) => req.url.endsWith('/relations'));
    expect(relationsRequest.request.params.get('type')).toBe('phonetic');
    relationsRequest.flush({ items: [{ glyph: '仁', relationType: 'phonetic' }] });
    await expect(relations).resolves.toEqual([{ glyph: '仁', relationType: 'phonetic' }]);

    const audio = service.getAudio('人');
    httpMock.expectOne((req) => req.url.endsWith('/audio')).flush({ items: [{ url: '/a.mp3' }] });
    await expect(audio).resolves.toEqual([{ url: '/a.mp3' }]);
  });

  it('loads the manifest as a flat object', async () => {
    const promise = service.getManifest({ page: 0, pageSize: 10 });
    const request = httpMock.expectOne((req) => req.url.includes('/hanzi/entry/manifest'));
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('pageSize')).toBe('10');
    request.flush({ datasetVersion: 'v1', total: 1 });

    await expect(promise).resolves.toMatchObject({ datasetVersion: 'v1', total: 1 });
  });

  it('unwraps entry and glyph license lists', async () => {
    const licenses = service.getLicenses();
    httpMock
      .expectOne((req) => req.url.includes('/hanzi/entry/license'))
      .flush({ data: [{ source: 'CC-CEDICT', license: 'CC BY-SA' }], total: 1 });
    await expect(licenses).resolves.toEqual([{ source: 'CC-CEDICT', license: 'CC BY-SA' }]);

    const glyphLicenses = service.getGlyphLicenses();
    httpMock
      .expectOne((req) => req.url.includes('/hanzi/glyph/license'))
      .flush({ data: [{ source: 'Arphic', license: 'Arphic PL' }], total: 1 });
    await expect(glyphLicenses).resolves.toEqual([{ source: 'Arphic', license: 'Arphic PL' }]);
  });
});
