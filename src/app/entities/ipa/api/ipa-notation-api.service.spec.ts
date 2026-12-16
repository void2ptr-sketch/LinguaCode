import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { IpaNotationService } from '../../../shared/api/generated/ipa-notation';
import { IpaNotationApiService } from './ipa-notation-api.service';

describe('IpaNotationApiService', () => {
  let service: IpaNotationApiService;
  const api = {
    listIpaVowelPivot: vi.fn(),
    listIpaVowelGrid: vi.fn(),
    listIpaConsonantPivot: vi.fn(),
    listIpaConsonantGrid: vi.fn(),
    listIpaOtherSymbols: vi.fn(),
    listIpaNonpulmonic: vi.fn(),
    listIpaSuprasegmental: vi.fn(),
    listIpaPhonemes: vi.fn(),
    listIpaInventory: vi.fn(),
    segmentIpa: vi.fn(),
    listIpaChecks: vi.fn(),
    getIpaCheckSummary: vi.fn(),
    listIpaOrphans: vi.fn(),
    listIpaCoverage: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [IpaNotationApiService, { provide: IpaNotationService, useValue: api }],
    });
    service = TestBed.inject(IpaNotationApiService);
  });

  it('unwraps and adapts the vowel pivot list', async () => {
    api.listIpaVowelPivot.mockReturnValue(
      of({ data: [{ rowOrder: 1, height: 'Верхний', frontUnr: 'i' }], total: 7 }),
    );

    const result = await service.listVowelPivot();

    expect(result.total).toBe(7);
    expect(result.items[0]?.height).toBe('Верхний');
    expect(result.items[0]?.frontUnr).toBe('i');
  });

  it('does not call the backend for an empty segmentation input', async () => {
    const result = await service.segment('   ');

    expect(api.segmentIpa).not.toHaveBeenCalled();
    expect(result).toEqual({ items: [], total: 0 });
  });

  it('sends a trimmed IPA string for segmentation', async () => {
    api.segmentIpa.mockReturnValue(
      of({ data: [{ seq: 1, symbol: 'ʃ', inInventory: true }], total: 1 }),
    );

    const result = await service.segment('  [ʃ]  ');

    expect(api.segmentIpa).toHaveBeenCalledWith({ ipa: '[ʃ]' });
    expect(result.items[0]?.symbol).toBe('ʃ');
  });

  it('requests diagnostics with no-cache headers', async () => {
    api.listIpaChecks.mockReturnValue(of({ data: [] }));

    await service.listChecks();

    expect(api.listIpaChecks).toHaveBeenCalledWith({
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
  });

  it('propagates transport errors', async () => {
    api.listIpaCoverage.mockReturnValue(
      new (await import('rxjs')).Observable((subscriber) => subscriber.error(new Error('boom'))),
    );

    await expect(service.listCoverage()).rejects.toThrow('boom');
  });
});
