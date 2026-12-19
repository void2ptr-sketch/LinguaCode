import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';

import { IpaCheckTableComponent, describeTier, tierAdvice } from './ipa-check-table.component';

import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import type { IpaAsyncState, IpaCheckRow } from '../../../../entities/ipa';

const checkRow: IpaCheckRow = {
  langBcp47: 'zh',
  phonemeId: 1,
  ipa: 'a',
  tier: 'exact',
  analysis: 'точное совпадение',
};

const createMockStore = () => ({
  checks: signal<IpaAsyncState<IpaCheckRow>>({
    status: 'success',
    items: [checkRow],
    total: 1,
    error: null,
  }),
  mode: signal<'simple' | 'pro'>('simple'),
  loadChecks: vi.fn(),
  selectSymbol: vi.fn(),
  clearSymbol: vi.fn(),
});

@Component({
  selector: 'app-router-outlet',
  template: '',
})
class MockRouterOutlet {}

describe('IpaCheckTableComponent', () => {
  let store: ReturnType<typeof createMockStore>;
  let component: IpaCheckTableComponent;

  beforeEach(async () => {
    store = createMockStore();

    await TestBed.configureTestingModule({
      imports: [IpaCheckTableComponent],
      providers: [
        { provide: IpaDictionaryStore, useValue: store },
        provideRouter([{ path: '**', component: MockRouterOutlet }]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: () => null,
                getAll: () => [],
              },
            },
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: vi.fn().mockResolvedValue(true),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(IpaCheckTableComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('describeTier', () => {
    it('returns label for exact tier', () => {
      expect(describeTier('exact')).toBe('точное совпадение');
    });

    it('returns label for composite tier', () => {
      expect(describeTier('composite')).toBe('составной символ');
    });

    it('returns label for orphan tier', () => {
      expect(describeTier('orphan')).toBe('символ вне инвентаря');
    });

    it('returns the tier itself when unknown', () => {
      expect(describeTier('custom-tier')).toBe('custom-tier');
    });

    it('returns dash for empty string', () => {
      expect(describeTier('')).toBe('—');
    });
  });

  describe('tierAdvice', () => {
    it('returns advice for exact tier', () => {
      expect(tierAdvice('exact')).toBe('Ничего делать не нужно — запись совпадает с инвентарём.');
    });

    it('returns advice for composite tier', () => {
      expect(tierAdvice('composite')).toBe(
        'Проверьте, что все части составного символа есть в инвентаре.',
      );
    });

    it('returns advice for orphan tier', () => {
      expect(tierAdvice('orphan')).toBe(
        'Добавьте отсутствующий символ в инвентарь или исправьте запись.',
      );
    });

    it('returns default advice for unknown tier', () => {
      expect(tierAdvice('custom-tier')).toBe('Проверьте запись вручную.');
    });
  });

  describe('filtered', () => {
    it('returns all items when no filters are active', () => {
      expect(component.filtered()).toHaveLength(1);
      expect(component.filtered()[0]).toBe(checkRow);
    });

    it('filters by query', () => {
      component.query.set('zh');
      expect(component.filtered()).toHaveLength(1);

      component.query.set('nonexistent');
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by lang', () => {
      component.lang.set(['zh']);
      expect(component.filtered()).toHaveLength(1);

      component.lang.set(['en']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by tier', () => {
      component.tier.set(['exact']);
      expect(component.filtered()).toHaveLength(1);

      component.tier.set(['orphan']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('combines multiple filters', () => {
      component.lang.set(['zh']);
      component.tier.set(['exact']);
      component.query.set('a');
      expect(component.filtered()).toHaveLength(1);
    });
  });

  describe('chips', () => {
    it('returns combined active filters', () => {
      component.lang.set(['zh']);
      component.tier.set(['exact']);
      expect(component.chips()).toEqual(['zh', 'exact']);
    });

    it('returns empty when no filters active', () => {
      expect(component.chips()).toEqual([]);
    });
  });

  describe('filterGroups', () => {
    it('returns lang and tier groups', () => {
      const groups = component.filterGroups();
      expect(groups).toHaveLength(2);
      expect(groups[0].key).toBe('lang');
      expect(groups[1].key).toBe('tier');
    });

    it('populates options from state items', () => {
      const groups = component.filterGroups();
      const langGroup = groups.find((g) => g.key === 'lang')!;
      expect(langGroup.options).toContain('zh');
    });
  });

  describe('selectRow / isSelected', () => {
    it('selects a row and marks it as selected', () => {
      component.selectRow(checkRow);
      expect(component.selectedRow()).toBe(checkRow);
      expect(component.isSelected(checkRow)).toBe(true);
    });

    it('returns false for different row', () => {
      component.selectRow(checkRow);
      const otherRow: IpaCheckRow = {
        ...checkRow,
        ipa: 'b',
        analysis: 'other',
      };
      expect(component.isSelected(otherRow)).toBe(false);
    });

    it('deselects when null is passed', () => {
      component.selectRow(checkRow);
      component.selectRow(null);
      expect(component.selectedRow()).toBeNull();
    });
  });

  describe('toggle', () => {
    it('adds a value to lang filter', () => {
      component.lang.set([]);
      component.toggle('lang', 'zh');
      expect(component.lang()).toEqual(['zh']);
    });

    it('removes a value from lang filter', () => {
      component.lang.set(['zh']);
      component.toggle('lang', 'zh');
      expect(component.lang()).toEqual([]);
    });

    it('adds a value to tier filter', () => {
      component.tier.set([]);
      component.toggle('tier', 'exact');
      expect(component.tier()).toEqual(['exact']);
    });

    it('removes a value from tier filter', () => {
      component.tier.set(['exact']);
      component.toggle('tier', 'exact');
      expect(component.tier()).toEqual([]);
    });
  });

  describe('reset', () => {
    it('clears all filters', () => {
      component.query.set('test');
      component.lang.set(['zh']);
      component.tier.set(['exact']);

      component.reset();

      expect(component.query()).toBe('');
      expect(component.lang()).toEqual([]);
      expect(component.tier()).toEqual([]);
    });
  });

  describe('reload', () => {
    it('calls store.loadChecks with true', () => {
      component.reload();
      expect(store.loadChecks).toHaveBeenCalledWith(true);
    });
  });

  describe('ngOnInit', () => {
    it('calls store.loadChecks', () => {
      expect(store.loadChecks).toHaveBeenCalledTimes(1);
    });
  });

  describe('template rendering', () => {
    it('renders state block for error status', () => {
      store.checks.set({
        status: 'error',
        items: [],
        total: 0,
        error: 'Test error',
      });
      TestBed.flushEffects();
      TestBed.inject(IpaDictionaryStore);

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('error');
    });

    it('renders state block for loading status', () => {
      store.checks.set({
        status: 'loading',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('loading');
    });

    it('renders state block for empty results', () => {
      store.checks.set({
        status: 'success',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('empty');
    });

    it('renders table when items exist', () => {
      store.checks.set({
        status: 'success',
        items: [checkRow],
        total: 1,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      fixture.detectChanges();

      const table = fixture.nativeElement.querySelector('table');
      expect(table).toBeTruthy();
    });

    it('renders panel when a row is selected', () => {
      store.checks.set({
        status: 'success',
        items: [checkRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      const freshComponent = fixture.componentInstance;
      fixture.detectChanges();

      freshComponent.selectRow(checkRow);
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector('.ipa-check-panel');
      expect(panel).toBeTruthy();
    });

    it('renders details section in pro mode', () => {
      store.mode.set('pro');
      store.checks.set({
        status: 'success',
        items: [checkRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      const freshComponent = fixture.componentInstance;
      fixture.detectChanges();

      freshComponent.selectRow(checkRow);
      fixture.detectChanges();

      const details = fixture.nativeElement.querySelector('.ipa-check-panel__details');
      expect(details).toBeTruthy();
    });

    it('renders tierAdvice for selected row', () => {
      store.checks.set({
        status: 'success',
        items: [checkRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      const freshComponent = fixture.componentInstance;
      fixture.detectChanges();

      freshComponent.selectRow(checkRow);
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector('.ipa-check-panel');
      expect(panel.textContent).toContain('Ничего делать не нужно');
    });

    it('renders tier column in simple mode with human-readable label', () => {
      store.mode.set('simple');
      store.checks.set({
        status: 'success',
        items: [checkRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      fixture.detectChanges();

      const tierCell = fixture.nativeElement.querySelectorAll('tbody td')[3];
      expect(tierCell.textContent).toContain('точное совпадение');
    });

    it('renders tier column in pro mode with raw tier value', () => {
      store.mode.set('pro');
      store.checks.set({
        status: 'success',
        items: [checkRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaCheckTableComponent);
      fixture.detectChanges();

      const tierCell = fixture.nativeElement.querySelectorAll('tbody td')[3];
      expect(tierCell.textContent).toContain('exact');
    });
  });
});
