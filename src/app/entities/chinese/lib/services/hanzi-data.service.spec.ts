import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../../environments/environment';
import type { HanziCharacterJson } from '../../model';
import { HanziDataService } from './hanzi-data.service';

const REN_JSON: HanziCharacterJson = {
  strokes: ['M 475 485 Z', 'M 462 456 Z'],
  medians: [
    [
      { x: 483, y: 736 },
      { x: 508, y: 702 },
    ],
    [
      { x: 474, y: 477 },
      { x: 477, y: 459 },
    ],
  ],
};

const NI_JSON: HanziCharacterJson = {
  strokes: [
    'M 100 100 Z',
    'M 200 200 Z',
    'M 300 300 Z',
    'M 400 400 Z',
    'M 500 500 Z',
    'M 600 600 Z',
    'M 700 700 Z',
  ],
  medians: [
    [
      { x: 100, y: 100 },
      { x: 120, y: 120 },
    ],
    [
      { x: 200, y: 200 },
      { x: 220, y: 220 },
    ],
    [
      { x: 300, y: 300 },
      { x: 320, y: 320 },
    ],
    [
      { x: 400, y: 400 },
      { x: 420, y: 420 },
    ],
    [
      { x: 500, y: 500 },
      { x: 520, y: 520 },
    ],
    [
      { x: 600, y: 600 },
      { x: 620, y: 620 },
    ],
    [
      { x: 700, y: 700 },
      { x: 720, y: 720 },
    ],
  ],
};

const HAO_JSON: HanziCharacterJson = {
  strokes: ['M 1 1 Z', 'M 2 2 Z', 'M 3 3 Z', 'M 4 4 Z', 'M 5 5 Z', 'M 6 6 Z'],
  medians: [
    [
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ],
    [
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ],
    [
      { x: 3, y: 3 },
      { x: 4, y: 4 },
    ],
    [
      { x: 4, y: 4 },
      { x: 5, y: 5 },
    ],
    [
      { x: 5, y: 5 },
      { x: 6, y: 6 },
    ],
    [
      { x: 6, y: 6 },
      { x: 7, y: 7 },
    ],
  ],
};

describe('HanziDataService', () => {
  let service: HanziDataService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    environment.useHanziApi = false;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(HanziDataService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should load character model from assets path', async () => {
    const promise = service.loadCharacter('人');
    const request = httpMock.expectOne('/assets/hanzi/%E4%BA%BA.json');
    expect(request.request.method).toBe('GET');
    request.flush(REN_JSON);

    const model = await promise;
    expect(model?.character).toBe('人');
    expect(model?.strokes.length).toBe(2);
    expect(service.hasCachedData('人')).toBe(true);
  });

  it('should cache missing characters', async () => {
    const promise = service.loadCharacter('未');
    httpMock.expectOne('/assets/hanzi/%E6%9C%AA.json').flush('not found', {
      status: 404,
      statusText: 'Not Found',
    });
    await Promise.resolve();
    httpMock.expectOne('/assets/hanzi/radical/%E6%9C%AA.json').flush('not found', {
      status: 404,
      statusText: 'Not Found',
    });
    await promise;

    expect(service.getLoadState('未')).toBe('missing');
    const second = await service.loadCharacter('未');
    expect(second).toBeNull();
    httpMock.expectNone('/assets/hanzi/%E6%9C%AA.json');
    httpMock.expectNone('/assets/hanzi/radical/%E6%9C%AA.json');
  });

  it('should load radicals from radical assets path when missing in main folder', async () => {
    const promise = service.loadCharacter('鬲');
    httpMock.expectOne('/assets/hanzi/%E9%AC%B2.json').flush('not found', {
      status: 404,
      statusText: 'Not Found',
    });
    await Promise.resolve();
    httpMock
      .expectOne('/assets/hanzi/radical/%E9%AC%B2.json')
      .flush({ strokes: ['M 0 0 Z'], medians: [[{ x: 0, y: 0 }]] });

    const model = await promise;
    expect(model?.character).toBe('鬲');
    expect(model?.strokes.length).toBe(1);
  });

  it('should prefetch all tab characters (你好 → 2 JSON)', async () => {
    const promise = service.loadCharacters(['你', '好']);
    const niRequest = httpMock.expectOne('/assets/hanzi/%E4%BD%A0.json');
    const haoRequest = httpMock.expectOne('/assets/hanzi/%E5%A5%BD.json');
    niRequest.flush(NI_JSON);
    haoRequest.flush(HAO_JSON);

    const models = await promise;
    expect(models.size).toBe(2);
    expect(models.get('你')?.character).toBe('你');
    expect(models.get('好')?.character).toBe('好');
  });
});

describe('HanziDataService offline smoke', () => {
  let service: HanziDataService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    environment.useHanziApi = false;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(HanziDataService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('should expose local relative asset URLs only (no CDN)', () => {
    expect(service.assetUrls('人')).toEqual([
      '/assets/hanzi/%E4%BA%BA.json',
      '/assets/hanzi/radical/%E4%BA%BA.json',
    ]);
    expect(service.assetUrl('人')).toBe('/assets/hanzi/%E4%BA%BA.json');
    expect(service.assetUrl('人')).not.toMatch(/^https?:\/\//);
  });

  it('should replay ghost/tracing data from cache without a second network request', async () => {
    const first = service.loadCharacter('人');
    httpMock.expectOne('/assets/hanzi/%E4%BA%BA.json').flush(REN_JSON);
    await first;

    const cached = await service.loadCharacter('人');
    httpMock.expectNone('/assets/hanzi/%E4%BA%BA.json');

    expect(cached?.character).toBe('人');
    expect(service.getCachedModel('人')?.strokes.length).toBe(2);
    expect(service.hasCachedData('人')).toBe(true);
  });

  it('should return null for empty character', async () => {
    const result = await service.loadCharacter('');
    expect(result).toBeNull();
    httpMock.expectNone('/assets/hanzi/');
  });

  it('should trim whitespace from character', async () => {
    const promise = service.loadCharacter(' 人 ');
    const request = httpMock.expectOne('/assets/hanzi/%E4%BA%BA.json');
    request.flush(REN_JSON);

    const model = await promise;
    expect(model?.character).toBe('人');
    expect(service.hasCachedData('人')).toBe(true);
  });

  it('should return null for cached missing character', async () => {
    service.clearCache();
    const promise = service.loadCharacter('未');
    httpMock.expectOne('/assets/hanzi/%E6%9C%AA.json').flush('not found', {
      status: 404,
      statusText: 'Not Found',
    });
    await Promise.resolve();
    httpMock.expectOne('/assets/hanzi/radical/%E6%9C%AA.json').flush('not found', {
      status: 404,
      statusText: 'Not Found',
    });
    await promise;

    const second = await service.loadCharacter('未');
    expect(second).toBeNull();
    expect(service.getLoadState('未')).toBe('missing');
  });

  it('should deduplicate in-flight requests', async () => {
    const promise1 = service.loadCharacter('人');
    const promise2 = service.loadCharacter('人');

    // Only one HTTP request should be made
    const request = httpMock.expectOne('/assets/hanzi/%E4%BA%BA.json');
    request.flush(REN_JSON);

    const [model1, model2] = await Promise.all([promise1, promise2]);
    expect(model1?.character).toBe('人');
    expect(model2?.character).toBe('人');
  });

  it('should return idle state for uncached character', () => {
    expect(service.getLoadState('未')).toBe('idle');
  });

  it('should return null for uncached model', () => {
    expect(service.getCachedModel('未')).toBeNull();
  });

  it('should clear cache and inflight requests', async () => {
    const promise = service.loadCharacter('人');
    httpMock.expectOne('/assets/hanzi/%E4%BA%BA.json').flush(REN_JSON);
    await promise;

    expect(service.hasCachedData('人')).toBe(true);
    service.clearCache();

    expect(service.hasCachedData('人')).toBe(false);
    expect(service.getLoadState('人')).toBe('idle');
    expect(service.getCachedModel('人')).toBeNull();
  });

  it('should handle non-404 error and set error state', async () => {
    service.clearCache();
    const promise = service.loadCharacter('人');
    httpMock.expectOne('/assets/hanzi/%E4%BA%BA.json').flush('Server error', {
      status: 500,
      statusText: 'Internal Server Error',
    });
    await promise;

    expect(service.getLoadState('人')).toBe('error');
    expect(service.getCachedModel('人')).toBeNull();
  });
});

describe('HanziDataService (API mode)', () => {
  let service: HanziDataService;
  let httpMock: HttpTestingController;

  const API_GLYPH_URL = '/api/v1/hanzi/glyph';
  const API_BATCH_URL = '/api/v1/hanzi/glyph/batch';

  beforeEach(() => {
    environment.useHanziApi = true;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(HanziDataService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    environment.useHanziApi = false;
    TestBed.resetTestingModule();
  });

  it('should load a single character from the glyph API', async () => {
    const promise = service.loadCharacter('人');
    const request = httpMock.expectOne(`${API_GLYPH_URL}/%E4%BA%BA`);
    expect(request.request.method).toBe('GET');
    request.flush({ data: { glyph: '人', strokes: REN_JSON.strokes, medians: REN_JSON.medians } });

    const model = await promise;
    expect(model?.character).toBe('人');
    expect(model?.strokes.length).toBe(2);
    expect(service.hasCachedData('人')).toBe(true);
  });

  it('should map 404 to a cached missing state without static fallback', async () => {
    const promise = service.loadCharacter('未');
    httpMock.expectOne(`${API_GLYPH_URL}/%E6%9C%AA`).flush('not found', {
      status: 404,
      statusText: 'Not Found',
    });
    await promise;

    expect(service.getLoadState('未')).toBe('missing');
    await expect(service.loadCharacter('未')).resolves.toBeNull();
    httpMock.expectNone(`${API_GLYPH_URL}/%E6%9C%AA`);
    httpMock.expectNone('/assets/hanzi/%E6%9C%AA.json');
  });

  it('should map 5xx to an error state and allow retry', async () => {
    const promise = service.loadCharacter('人');
    httpMock.expectOne(`${API_GLYPH_URL}/%E4%BA%BA`).flush('boom', {
      status: 500,
      statusText: 'Internal Server Error',
    });
    await promise;

    expect(service.getLoadState('人')).toBe('error');
    expect(service.getCachedModel('人')).toBeNull();
  });

  it('should batch-load uncached characters with a single POST', async () => {
    const promise = service.loadCharacters(['你', '好', '未']);
    const request = httpMock.expectOne(API_BATCH_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ glyphs: ['你', '好', '未'] });
    request.flush({
      data: {
        items: {
          你: { glyph: '你', strokes: NI_JSON.strokes, medians: NI_JSON.medians },
          好: { glyph: '好', strokes: HAO_JSON.strokes, medians: HAO_JSON.medians },
        },
        order: ['你', '好'],
        missing: ['未'],
      },
    });

    const models = await promise;
    expect(models.size).toBe(2);
    expect(models.get('你')?.character).toBe('你');
    expect(models.get('好')?.character).toBe('好');
    expect(service.getLoadState('未')).toBe('missing');
    httpMock.expectNone('/assets/hanzi/%E4%BD%A0.json');
  });

  it('should not re-request cached or missing glyphs in batch mode', async () => {
    const first = service.loadCharacters(['你']);
    httpMock.expectOne(API_BATCH_URL).flush({
      data: {
        items: { 你: { glyph: '你', strokes: NI_JSON.strokes, medians: NI_JSON.medians } },
        order: ['你'],
        missing: [],
      },
    });
    await first;

    const second = await service.loadCharacters(['你']);
    expect(second.get('你')?.character).toBe('你');
    httpMock.expectNone(API_BATCH_URL);
  });

  it('should deduplicate concurrent single requests', async () => {
    const first = service.loadCharacter('人');
    const second = service.loadCharacter('人');

    const request = httpMock.expectOne(`${API_GLYPH_URL}/%E4%BA%BA`);
    request.flush({ data: { glyph: '人', strokes: REN_JSON.strokes, medians: REN_JSON.medians } });

    const [model1, model2] = await Promise.all([first, second]);
    expect(model1?.character).toBe('人');
    expect(model2?.character).toBe('人');
  });

  it('should reuse an in-flight single request instead of duplicating it in a batch', async () => {
    const single = service.loadCharacter('人');
    const singleRequest = httpMock.expectOne(`${API_GLYPH_URL}/%E4%BA%BA`);

    const batch = service.loadCharacters(['人', '你']);
    const batchRequest = httpMock.expectOne(API_BATCH_URL);
    expect(batchRequest.request.body).toEqual({ glyphs: ['你'] });

    singleRequest.flush({
      data: { glyph: '人', strokes: REN_JSON.strokes, medians: REN_JSON.medians },
    });
    batchRequest.flush({
      data: {
        items: { 你: { glyph: '你', strokes: NI_JSON.strokes, medians: NI_JSON.medians } },
        order: ['你'],
        missing: [],
      },
    });

    const [singleModel, batchModels] = await Promise.all([single, batch]);
    expect(singleModel?.character).toBe('人');
    expect(batchModels.get('人')?.character).toBe('人');
    expect(batchModels.get('你')?.character).toBe('你');
  });
});
