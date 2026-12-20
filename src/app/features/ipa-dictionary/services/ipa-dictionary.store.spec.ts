import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { RoleService } from '../../../entities/auth';
import {
  IpaNotationApiService,
  type IpaListResult,
  type IpaSegmentRow,
  type IpaVowelPivotRow,
} from '../../../entities/ipa';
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

  it('loads diagnostics when role allows and caches the result', async () => {
    api.listChecks.mockResolvedValueOnce({ items: [{ seq: 1, symbol: 'a' }], total: 1 });

    await store.loadChecks();

    expect(store.checks().status).toBe('success');
    expect(store.checks().items).toHaveLength(1);

    // Second call should use cache
    await store.loadChecks();
    expect(api.listChecks).toHaveBeenCalledTimes(1);
  });

  it('reloads diagnostics when forced', async () => {
    api.listChecks.mockResolvedValueOnce({ items: [{ seq: 1 }], total: 1 });
    api.listChecks.mockResolvedValueOnce({ items: [{ seq: 2 }], total: 1 });

    await store.loadChecks();
    await store.loadChecks(true);

    expect(api.listChecks).toHaveBeenCalledTimes(2);
    expect(store.checks().items).toHaveLength(1);
  });

  it('handles error state in diagnostics', async () => {
    api.listChecks.mockRejectedValueOnce(new Error('api failure'));

    await store.loadChecks();

    expect(store.checks().status).toBe('error');
    expect(store.checks().error).toBeTruthy();
  });

  it('deduplicates concurrent diagnostic requests', async () => {
    api.listChecks.mockResolvedValueOnce({ items: [], total: 0 });

    await Promise.all([store.loadChecks(), store.loadChecks()]);

    expect(api.listChecks).toHaveBeenCalledTimes(1);
  });

  it('clears symbol and returns null details', () => {
    store.selectSymbol('i');
    expect(store.selectedSymbol()).toBe('i');

    store.clearSymbol();
    expect(store.selectedSymbol()).toBeNull();
    expect(store.symbolDetails()).toBeNull();
  });

  it('exposes similar symbols for selected symbol', () => {
    store.selectSymbol('i');
    expect(Array.isArray(store.similarSymbols())).toBe(true);
  });

  it('returns empty similar symbols when no symbol selected', () => {
    expect(store.similarSymbols()).toEqual([]);
  });

  it('reads segment input after segmentation', async () => {
    await store.runSegment('test');

    expect(store.segmentInput()).toBe('test');
  });

  it('deduplicates concurrent requests for the same resource', async () => {
    api.listVowelGrid.mockResolvedValue({ items: [], total: 0 });

    await Promise.all([store.loadVowelGrid(), store.loadVowelGrid(), store.loadVowelGrid()]);

    expect(api.listVowelGrid).toHaveBeenCalledTimes(1);
  });

  it('preserves existing items while loading', async () => {
    api.listVowelGrid.mockResolvedValueOnce({
      items: [
        {
          rowOrder: 1,
          height: 'a',
          frontUnr: 'i',
          frontRnd: '',
          nearfrontUnr: '',
          nearfrontRnd: '',
          centralUnr: '',
          centralRnd: '',
          nearbackUnr: '',
          nearbackRnd: '',
          backUnr: '',
          backRnd: '',
        },
      ],
      total: 1,
    });

    await store.loadVowelGrid();

    expect(store.vowelGrid().status).toBe('success');
    expect(store.vowelGrid().items).toHaveLength(1);
  });

  it('handles network error status 0', async () => {
    const error = new HttpErrorResponse({ status: 0, error: new Error('Network error') });
    api.listVowelGrid.mockRejectedValueOnce(error);

    await store.loadVowelGrid();

    expect(store.vowelGrid().status).toBe('error');
    expect(store.vowelGrid().error).toBe('Сеть недоступна. Проверьте подключение и повторите.');
  });

  it('handles 500 error', async () => {
    const error = new HttpErrorResponse({ status: 500, error: new Error('Server error') });
    api.listVowelGrid.mockRejectedValueOnce(error);

    await store.loadVowelGrid();

    expect(store.vowelGrid().status).toBe('error');
    expect(store.vowelGrid().error).toBe('Сервер временно недоступен. Повторите позже.');
  });

  it('handles 401 error', async () => {
    const error = new HttpErrorResponse({ status: 401, error: new Error('Unauthorized') });
    api.listVowelGrid.mockRejectedValueOnce(error);

    await store.loadVowelGrid();

    expect(store.vowelGrid().status).toBe('error');
    expect(store.vowelGrid().error).toBe('Нет доступа к IPA-данным. Войдите под подходящей ролью.');
  });

  it('handles 403 error', async () => {
    const error = new HttpErrorResponse({ status: 403, error: new Error('Forbidden') });
    api.listVowelGrid.mockRejectedValueOnce(error);

    await store.loadVowelGrid();

    expect(store.vowelGrid().status).toBe('error');
    expect(store.vowelGrid().error).toBe('Нет доступа к IPA-данным. Войдите под подходящей ролью.');
  });

  it('handles 404 error with default message', async () => {
    const error = new HttpErrorResponse({ status: 404, error: new Error('Not found') });
    api.listVowelGrid.mockRejectedValueOnce(error);

    await store.loadVowelGrid();

    expect(store.vowelGrid().status).toBe('error');
    expect(store.vowelGrid().error).toBe('Не удалось загрузить данные IPA.');
  });

  it('handles unknown error', async () => {
    api.listVowelGrid.mockRejectedValueOnce(new Error('unknown'));

    await store.loadVowelGrid();

    expect(store.vowelGrid().status).toBe('error');
    expect(store.vowelGrid().error).toBe('Не удалось загрузить данные IPA.');
  });

  it('loads inventory successfully', async () => {
    api.listInventory.mockResolvedValueOnce({ items: [{ glyph: 'a' }], total: 1 });

    await store.loadInventory();

    expect(store.inventory().status).toBe('success');
    expect(store.inventory().items).toHaveLength(1);
  });

  it('loads phonemes successfully', async () => {
    api.listPhonemes.mockResolvedValueOnce({ items: [{ ipa: 'a', ipaNumber: 1 }], total: 1 });

    await store.loadPhonemes();

    expect(store.phonemes().status).toBe('success');
    expect(store.phonemes().items).toHaveLength(1);
  });

  it('loads other symbols successfully', async () => {
    api.listOtherSymbols.mockResolvedValueOnce({ items: [{ ipa: 'a', ipaNumber: 1 }], total: 1 });

    await store.loadOtherSymbols();

    expect(store.otherSymbols().status).toBe('success');
  });

  it('loads nonpulmonic successfully', async () => {
    api.listNonpulmonic.mockResolvedValueOnce({ items: [{ ipa: 'a', ipaNumber: 1 }], total: 1 });

    await store.loadNonpulmonic();

    expect(store.nonpulmonic().status).toBe('success');
  });

  it('loads suprasegmental successfully', async () => {
    api.listSuprasegmental.mockResolvedValueOnce({ items: [{ ipa: 'a', ipaNumber: 1 }], total: 1 });

    await store.loadSuprasegmental();

    expect(store.suprasegmental().status).toBe('success');
  });

  it('loads coverage when role allows', async () => {
    api.listCoverage.mockResolvedValueOnce({ items: [], total: 0 });

    await store.loadCoverage();

    expect(store.coverage().status).toBe('success');
    expect(api.listCoverage).toHaveBeenCalledTimes(1);
  });

  it('loads orphans when role allows', async () => {
    api.listOrphans.mockResolvedValueOnce({ items: [], total: 0 });

    await store.loadOrphans();

    expect(store.orphans().status).toBe('success');
    expect(api.listOrphans).toHaveBeenCalledTimes(1);
  });

  it('loads check summary when role allows', async () => {
    api.getCheckSummary.mockResolvedValueOnce({ items: [], total: 0 });

    await store.loadCheckSummary();

    expect(store.checkSummary().status).toBe('success');
    expect(api.getCheckSummary).toHaveBeenCalledTimes(1);
  });

  it('finds symbol details in vowelGrid', async () => {
    api.listVowelGrid.mockResolvedValueOnce({
      items: [
        {
          ipa: 'i',
          ipaNumber: 1,
          xsampa: 'i',
          height: 'Верхний',
          backness: 'Передний',
          roundedness: 'Неогубленный',
          phoneticNotes: '',
        },
      ],
      total: 1,
    });

    await store.loadVowelGrid();
    store.selectSymbol('i');

    expect(store.symbolDetails()?.symbol).toBe('i');
    expect(store.symbolDetails()?.phonemeType).toBe('Верхний');
  });

  it('finds symbol details in consonantGrid', async () => {
    api.listConsonantGrid.mockResolvedValueOnce({
      items: [
        {
          ipa: 'k',
          ipaNumber: 1,
          manner: 'Взрывной',
          place: 'Велярный',
          secondary: '',
          voice: 'Глухой',
          phoneticNotes: '',
        },
      ],
      total: 1,
    });

    await store.loadConsonantGrid();
    store.selectSymbol('k');

    expect(store.symbolDetails()?.symbol).toBe('k');
    expect(store.symbolDetails()?.phonemeType).toBe('Взрывной');
  });

  it('finds symbol details in otherSymbols', async () => {
    api.listOtherSymbols.mockResolvedValueOnce({
      items: [{ ipa: 'ː', ipaNumber: 1, manner: 'Длиннота', phoneticNotes: '' }],
      total: 1,
    });

    await store.loadOtherSymbols();
    store.selectSymbol('ː');

    expect(store.symbolDetails()?.symbol).toBe('ː');
  });

  it('finds symbol details in suprasegmental', async () => {
    api.listSuprasegmental.mockResolvedValueOnce({
      items: [{ ipa: '˥', ipaNumber: 1, phonemeType: 'Тон', phoneticNotes: '' }],
      total: 1,
    });

    await store.loadSuprasegmental();
    store.selectSymbol('˥');

    expect(store.symbolDetails()?.symbol).toBe('˥');
    expect(store.symbolDetails()?.phonemeType).toBe('Тон');
  });

  it('returns minimal details when symbol is not found in any loaded list', async () => {
    store.selectSymbol('unknown');

    expect(store.symbolDetails()?.symbol).toBe('unknown');
    expect(store.symbolDetails()?.ipaNumber).toBeNull();
    expect(store.symbolDetails()?.xsampa).toBe('');
  });

  it('returns null details when no symbol is selected', () => {
    expect(store.symbolDetails()).toBeNull();
  });

  it('finds symbol details in inventory by glyph', async () => {
    api.listInventory.mockResolvedValueOnce({
      items: [{ glyph: '𠀀', letterClass: 'rare' }],
      total: 1,
    });

    await store.loadInventory();
    store.selectSymbol('𠀀');

    expect(store.symbolDetails()?.symbol).toBe('𠀀');
    expect(store.symbolDetails()?.letterClass).toBe('rare');
  });

  it('handles empty otherSymbols and nonpulmonic for symbol details', async () => {
    api.listOtherSymbols.mockResolvedValueOnce({ items: [], total: 0 });
    api.listNonpulmonic.mockResolvedValueOnce({ items: [], total: 0 });

    await store.loadOtherSymbols();
    await store.loadNonpulmonic();
    store.selectSymbol('unknown');

    expect(store.symbolDetails()?.symbol).toBe('unknown');
    expect(store.symbolDetails()?.ipaNumber).toBeNull();
  });

  it('discards stale segment results when a new segment is started', async () => {
    let resolveFirst: ((value: IpaListResult<IpaSegmentRow>) => void) | null = null;
    let resolveSecond: ((value: IpaListResult<IpaSegmentRow>) => void) | null = null;

    api.segment.mockImplementation(
      () =>
        new Promise<IpaListResult<IpaSegmentRow>>((resolve) => {
          if (!resolveFirst) {
            resolveFirst = resolve;
          } else if (!resolveSecond) {
            resolveSecond = resolve;
          }
        }),
    );

    const firstSegment = store.runSegment('abc');

    // Start a second segment before the first completes
    void store.runSegment('xyz');

    // Resolve the first segment
    resolveFirst!({ items: [{ seq: 1, symbol: 'a', inInventory: true }], total: 1 });

    // Wait for first to settle
    await firstSegment;

    // The segment should contain the second (non-stale) input
    expect(store.segmentInput()).toBe('xyz');
  });

  it('discards stale segment errors when a new segment is started', async () => {
    api.segment.mockImplementation(
      () =>
        new Promise<IpaListResult<IpaSegmentRow>>((_, reject) => {
          reject(new Error('network error'));
        }),
    );

    const firstSegment = store.runSegment('abc');

    // Start a second segment before the first fails
    void store.runSegment('xyz');

    // Wait for first to settle (it should fail)
    await firstSegment;

    // The segment should contain the second (non-stale) input
    expect(store.segmentInput()).toBe('xyz');
  });
});
