import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { RoleService } from '../../../entities/auth';
import { IpaNotationApiService, type IpaVowelPivotRow } from '../../../entities/ipa';
import { IpaDictionaryStore } from './ipa-dictionary.store';

const vowelRow: IpaVowelPivotRow = {
  rowOrder: 1,
  height: 'Верхний',
  frontUnr: 'i',
  frontRnd: 'y',
  nearfrontUnr: '',
  nearfrontRnd: '',
  centralUnr: '',
  centralRnd: '',
  nearbackUnr: '',
  nearbackRnd: '',
  backUnr: '',
  backRnd: 'u',
};

const createApi = () => ({
  listVowelPivot: vi.fn(),
  listVowelGrid: vi.fn(),
  listConsonantPivot: vi.fn(),
  listConsonantGrid: vi.fn(),
  listOtherSymbols: vi.fn(),
  listNonpulmonic: vi.fn(),
  listSuprasegmental: vi.fn(),
  listPhonemes: vi.fn(),
  listInventory: vi.fn(),
  segment: vi.fn(),
  listChecks: vi.fn(),
  getCheckSummary: vi.fn(),
  listOrphans: vi.fn(),
  listCoverage: vi.fn(),
});

describe('IpaDictionaryStore', () => {
  let store: IpaDictionaryStore;
  let api: ReturnType<typeof createApi>;
  const canCreateContent = signal(true);

  beforeEach(() => {
    api = createApi();
    canCreateContent.set(true);
    api.listVowelPivot.mockResolvedValue({ items: [vowelRow], total: 1 });
    api.listVowelGrid.mockResolvedValue({ items: [], total: 0 });
    api.listChecks.mockResolvedValue({ items: [], total: 0 });
    api.segment.mockResolvedValue({
      items: [{ seq: 1, symbol: 'ʃ', inInventory: true }],
      total: 1,
    });

    TestBed.configureTestingModule({
      providers: [
        IpaDictionaryStore,
        { provide: IpaNotationApiService, useValue: api },
        { provide: RoleService, useValue: { canCreateContent } },
      ],
    });
    store = TestBed.inject(IpaDictionaryStore);
  });

  it('loads a resource and caches the successful result', async () => {
    await store.loadVowelPivot();

    expect(store.vowelPivot().status).toBe('success');
    expect(store.vowelPivot().items).toHaveLength(1);
    expect(store.vowelPivot().total).toBe(1);

    await store.loadVowelPivot();
    expect(api.listVowelPivot).toHaveBeenCalledTimes(1);
  });

  it('deduplicates concurrent requests', async () => {
    await Promise.all([store.loadVowelPivot(), store.loadVowelPivot()]);
    expect(api.listVowelPivot).toHaveBeenCalledTimes(1);
  });

  it('reloads when forced even after caching', async () => {
    await store.loadVowelPivot();
    await store.loadVowelPivot(true);
    expect(api.listVowelPivot).toHaveBeenCalledTimes(2);
  });

  it('stores an error state and allows retry', async () => {
    api.listVowelPivot.mockRejectedValueOnce(new Error('boom'));

    await store.loadVowelPivot();
    expect(store.vowelPivot().status).toBe('error');
    expect(store.vowelPivot().error).toBeTruthy();

    await store.loadVowelPivot(true);
    expect(store.vowelPivot().status).toBe('success');
  });

  it('does not request diagnostics without the author role', async () => {
    canCreateContent.set(false);

    await store.loadChecks();

    expect(api.listChecks).not.toHaveBeenCalled();
    expect(store.checks().status).toBe('success');
    expect(store.checks().items).toEqual([]);
  });

  it('requests diagnostics when the role allows it', async () => {
    await store.loadChecks();
    expect(api.listChecks).toHaveBeenCalledTimes(1);
  });

  it('clears segmentation without a request for empty input', async () => {
    await store.runSegment('   ');

    expect(api.segment).not.toHaveBeenCalled();
    expect(store.segment().status).toBe('success');
    expect(store.segment().items).toEqual([]);
  });

  it('segments a non-empty string', async () => {
    await store.runSegment(' ʃ ');

    expect(api.segment).toHaveBeenCalledWith('ʃ');
    expect(store.segmentInput()).toBe('ʃ');
    expect(store.segment().items[0]?.symbol).toBe('ʃ');
  });

  it('exposes details for the selected symbol from loaded lists', async () => {
    await store.loadVowelPivot();
    store.selectSymbol('i');

    expect(store.symbolDetails()?.symbol).toBe('i');
    expect(store.symbolDetails()?.ipaNumber).toBeNull();

    store.clearSymbol();
    expect(store.symbolDetails()).toBeNull();
  });

  it('persists the display mode', () => {
    store.setMode('pro');
    expect(store.mode()).toBe('pro');
    expect(localStorage.getItem('lingua-code.ipa.mode')).toBe('pro');
  });
});
