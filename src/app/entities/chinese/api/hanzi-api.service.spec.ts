import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { HanziGlyphBatchResponse, HanziGlyphDto, HanziGlyphManifestDto } from '../model';
import { HanziApiService } from './hanzi-api.service';

const REN_DTO: HanziGlyphDto = {
  glyph: '人',
  kind: 'stroke-model',
  strokes: ['M 475 485 Z', 'M 462 456 Z'],
  medians: [
    [
      [483, 736],
      [508, 702],
    ],
  ],
  radStrokes: null,
  strokeCount: 2,
  checksum: 'abc123',
};

const API_GLYPH_URL = '/api/v1/hanzi/glyph';
const API_BATCH_URL = '/api/v1/hanzi/glyph/batch';
const API_MANIFEST_URL = '/api/v1/hanzi/glyph/manifest';

describe('HanziApiService', () => {
  let service: HanziApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(HanziApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  const expectGlyphRequest = (url: string): TestRequest =>
    httpMock.expectOne((request) => request.url === url && request.method === 'GET');

  describe('getGlyph', () => {
    it('loads a single glyph and unwraps the ApiResponse envelope', async () => {
      const promise = service.getGlyph('人');
      const request = expectGlyphRequest(`${API_GLYPH_URL}/%E4%BA%BA`);
      expect(request.request.headers.get('Accept')).toBe('application/json');
      request.flush({ data: REN_DTO });

      const dto = await promise;
      expect(dto?.glyph).toBe('人');
      expect(dto?.strokes.length).toBe(2);
    });

    it('adds the immutable-cache checksum as ?v=', async () => {
      const promise = service.getGlyph('人', 'abc123');
      const request = httpMock.expectOne(
        (req) => req.url === `${API_GLYPH_URL}/%E4%BA%BA` && req.method === 'GET',
      );
      expect(request.request.params.get('v')).toBe('abc123');
      request.flush({ data: REN_DTO });

      await promise;
    });

    it('normalises the glyph to NFC and trims it', async () => {
      const promise = service.getGlyph(' 人 ');
      expectGlyphRequest(`${API_GLYPH_URL}/%E4%BA%BA`).flush({ data: REN_DTO });

      const dto = await promise;
      expect(dto?.glyph).toBe('人');
    });

    it('returns null for an empty glyph without a request', async () => {
      const dto = await service.getGlyph('   ');
      expect(dto).toBeNull();
      httpMock.expectNone((req) => req.url.startsWith(API_GLYPH_URL));
    });

    it('returns null on 404', async () => {
      const promise = service.getGlyph('未');
      expectGlyphRequest(`${API_GLYPH_URL}/%E6%9C%AA`).flush('not found', {
        status: 404,
        statusText: 'Not Found',
      });

      await expect(promise).resolves.toBeNull();
    });

    it('rethrows transport errors', async () => {
      const promise = service.getGlyph('人');
      expectGlyphRequest(`${API_GLYPH_URL}/%E4%BA%BA`).flush('boom', {
        status: 500,
        statusText: 'Internal Server Error',
      });

      await expect(promise).rejects.toMatchObject({ status: 500 });
    });
  });

  describe('getGlyphs', () => {
    it('posts deduplicated glyphs and returns items/order/missing', async () => {
      const response: HanziGlyphBatchResponse = {
        items: { 人: REN_DTO },
        order: ['人'],
        missing: ['未'],
      };
      const promise = service.getGlyphs(['人', '人', '未', ' ']);
      const request = httpMock.expectOne(
        (req) => req.url === API_BATCH_URL && req.method === 'POST',
      );
      expect(request.request.body).toEqual({ glyphs: ['人', '未'] });
      request.flush({ data: response });

      const result = await promise;
      expect(result.items['人']).toEqual(REN_DTO);
      expect(result.order).toEqual(['人']);
      expect(result.missing).toEqual(['未']);
    });

    it('chunks requests above the 100-glyph limit', async () => {
      const glyphs = Array.from({ length: 101 }, (_, index) => `g${index}`);
      const promise = service.getGlyphs(glyphs);

      const first = httpMock.expectOne((req) => req.url === API_BATCH_URL && req.method === 'POST');
      expect((first.request.body as { glyphs: string[] }).glyphs.length).toBe(100);
      first.flush({ data: { items: {}, order: [], missing: [] } });

      // Flush microtasks so the service processes the first response,
      // then yield to the macrotask queue so the second chunk fires.
      await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));

      const second = httpMock.expectOne(
        (req) => req.url === API_BATCH_URL && req.method === 'POST',
      );
      expect((second.request.body as { glyphs: string[] }).glyphs.length).toBe(1);
      second.flush({ data: { items: {}, order: [], missing: [] } });

      await promise;
    });

    it('makes no request for an empty glyph list', async () => {
      const result = await service.getGlyphs([]);
      expect(result.items).toEqual({});
      httpMock.expectNone((req) => req.url === API_BATCH_URL);
    });
  });

  describe('getManifest', () => {
    it('requests the manifest with 0-based page and pageSize', async () => {
      const manifest: HanziGlyphManifestDto = {
        datasetVersion: '2026.12.1',
        glyphs: [{ glyph: '行', strokeCount: 6, checksum: 'abc' }],
        page: 0,
        pageSize: 300,
        total: 1,
      };
      const promise = service.getManifest();
      const request = httpMock.expectOne(
        (req) => req.url === API_MANIFEST_URL && req.method === 'GET',
      );
      expect(request.request.params.get('page')).toBe('0');
      expect(request.request.params.get('pageSize')).toBe('300');
      request.flush({ data: manifest });

      const result = await promise;
      expect(result.glyphs[0]?.glyph).toBe('行');
    });

    it('passes the sort parameter', async () => {
      const promise = service.getManifest({ page: 2, pageSize: 10, sort: 'strokeCount' });
      const request = httpMock.expectOne(
        (req) => req.url === API_MANIFEST_URL && req.method === 'GET',
      );
      expect(request.request.params.get('page')).toBe('2');
      expect(request.request.params.get('pageSize')).toBe('10');
      expect(request.request.params.get('sort')).toBe('strokeCount');
      request.flush({ data: { glyphs: [] } });

      await promise;
    });
  });
});
