import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { signal } from '@angular/core';

import { IpaConsonantGridComponent } from './ipa-consonant-grid.component';
import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  IpaTableShellComponent,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import { IpaSymbolCardsComponent } from '../ipa-symbol-cards/ipa-symbol-cards.component';
import type { IpaAsyncState, IpaConsonantGridRow } from '../../../../entities/ipa';

const consonantRow: IpaConsonantGridRow = {
  ipa: 'k',
  ipaNumber: 1,
  xsampa: 'k',
  manner: 'Взрывной',
  place: 'Велярный',
  voicing: 'Глухой',
  phoneticNotes: '',
};

const createMockStore = () => ({
  consonantGrid: signal<IpaAsyncState<IpaConsonantGridRow>>({
    status: 'success',
    items: [consonantRow],
    total: 1,
    error: null,
  }),
  selectedSymbol: signal<string | null>(null),
  mode: signal<'simple' | 'pro'>('simple'),
  loadConsonantGrid: vi.fn(),
  selectSymbol: vi.fn(),
  clearSymbol: vi.fn(),
});

describe('IpaConsonantGridComponent', () => {
  let store: ReturnType<typeof createMockStore>;
  let component: IpaConsonantGridComponent;

  beforeEach(async () => {
    store = createMockStore();

    await TestBed.configureTestingModule({
      imports: [
        IpaConsonantGridComponent,
        IpaFilterBarComponent,
        IpaStateBlockComponent,
        IpaSymbolComponent,
        IpaTableShellComponent,
        IpaSymbolCardsComponent,
      ],
      providers: [
        { provide: IpaDictionaryStore, useValue: store },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: () => null,
                getAll: () => [],
              } as unknown as never,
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

    const fixture = TestBed.createComponent(IpaConsonantGridComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('filtered', () => {
    it('returns all items when no filters are active', () => {
      expect(component.filtered()).toHaveLength(1);
      expect(component.filtered()[0]).toBe(consonantRow);
    });

    it('filters by manner', () => {
      component.manner.set(['Взрывной']);
      expect(component.filtered()).toHaveLength(1);

      component.manner.set(['Фрикативный']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by place', () => {
      component.place.set(['Велярный']);
      expect(component.filtered()).toHaveLength(1);

      component.place.set(['Губно-зубной']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by voicing', () => {
      component.voicing.set(['Глухой']);
      expect(component.filtered()).toHaveLength(1);

      component.voicing.set(['Звонкий']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by query', () => {
      component.query.set('k');
      expect(component.filtered()).toHaveLength(1);

      component.query.set('nonexistent');
      expect(component.filtered()).toHaveLength(0);
    });

    it('combines manner and place filters', () => {
      component.manner.set(['Взрывной']);
      component.place.set(['Велярный']);
      expect(component.filtered()).toHaveLength(1);
    });
  });

  describe('chips', () => {
    it('returns combined active filters', () => {
      component.manner.set(['Взрывной']);
      component.place.set(['Велярный']);
      component.voicing.set(['Глухой']);
      expect(component.chips()).toEqual(['Взрывной', 'Велярный', 'Глухой']);
    });

    it('returns empty when no filters active', () => {
      expect(component.chips()).toEqual([]);
    });
  });

  describe('filterGroups', () => {
    it('returns manner, place, and voicing groups', () => {
      const groups = component.filterGroups();
      expect(groups).toHaveLength(3);
      expect(groups[0].key).toBe('manner');
      expect(groups[1].key).toBe('place');
      expect(groups[2].key).toBe('voicing');
    });

    it('populates options from state items', () => {
      const groups = component.filterGroups();
      const mannerGroup = groups.find((g) => g.key === 'manner')!;
      expect(mannerGroup.options).toContain('Взрывной');
    });
  });

  describe('mobileCards', () => {
    it('maps filtered items to card format', () => {
      const cards = component.mobileCards();
      expect(cards).toHaveLength(1);
      expect(cards[0].symbol).toBe('k');
      expect(cards[0].meta).toContain('Взрывной');
    });

    it('excludes empty fields from meta', () => {
      const rowWithEmptyNotes: IpaConsonantGridRow = {
        ...consonantRow,
        phoneticNotes: '',
      };
      store.consonantGrid.set({
        status: 'success',
        items: [rowWithEmptyNotes],
        total: 1,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      const freshComponent = fixture.componentInstance;
      fixture.detectChanges();

      const cards = freshComponent.mobileCards();
      expect(cards[0].notes).toBe('');
    });
  });

  describe('toggle', () => {
    it('adds a value to manner filter', () => {
      component.manner.set([]);
      component.toggle('manner', 'Взрывной');
      expect(component.manner()).toEqual(['Взрывной']);
    });

    it('removes a value from manner filter', () => {
      component.manner.set(['Взрывной']);
      component.toggle('manner', 'Взрывной');
      expect(component.manner()).toEqual([]);
    });

    it('adds a value to place filter', () => {
      component.place.set([]);
      component.toggle('place', 'Велярный');
      expect(component.place()).toEqual(['Велярный']);
    });

    it('removes a value from place filter', () => {
      component.place.set(['Велярный']);
      component.toggle('place', 'Велярный');
      expect(component.place()).toEqual([]);
    });

    it('adds a value to voicing filter', () => {
      component.voicing.set([]);
      component.toggle('voicing', 'Глухой');
      expect(component.voicing()).toEqual(['Глухой']);
    });

    it('removes a value from voicing filter', () => {
      component.voicing.set(['Глухой']);
      component.toggle('voicing', 'Глухой');
      expect(component.voicing()).toEqual([]);
    });
  });

  describe('reset', () => {
    it('clears all filters', () => {
      component.query.set('test');
      component.manner.set(['Взрывной']);
      component.place.set(['Велярный']);
      component.voicing.set(['Глухой']);

      component.reset();

      expect(component.query()).toBe('');
      expect(component.manner()).toEqual([]);
      expect(component.place()).toEqual([]);
      expect(component.voicing()).toEqual([]);
    });
  });

  describe('reload', () => {
    it('calls store.loadConsonantGrid with true', () => {
      component.reload();
      expect(store.loadConsonantGrid).toHaveBeenCalledWith(true);
    });
  });

  describe('selectSymbol', () => {
    it('calls store.selectSymbol', () => {
      component.selectSymbol('k');
      expect(store.selectSymbol).toHaveBeenCalledWith('k');
    });
  });

  describe('showInPivot', () => {
    it('navigates to pivot with symbol query', async () => {
      const router = TestBed.inject(Router);
      await component.showInPivot('k');
      expect(router.navigate).toHaveBeenCalledWith(['/dictionary/ipa/consonants/pivot'], {
        queryParams: { symbol: 'k' },
      });
    });
  });

  describe('ngOnInit', () => {
    it('calls store.loadConsonantGrid', () => {
      expect(store.loadConsonantGrid).toHaveBeenCalledTimes(1);
    });
  });

  describe('template rendering', () => {
    it('renders state block for error status', () => {
      store.consonantGrid.set({
        status: 'error',
        items: [],
        total: 0,
        error: 'Test error',
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('error');
    });

    it('renders state block for loading status', () => {
      store.consonantGrid.set({
        status: 'loading',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('loading');
    });

    it('renders state block for empty results', () => {
      store.consonantGrid.set({
        status: 'success',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('empty');
    });

    it('renders table when items exist', () => {
      store.consonantGrid.set({
        status: 'success',
        items: [consonantRow],
        total: 1,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const table = fixture.nativeElement.querySelector('table');
      expect(table).toBeTruthy();
    });

    it('renders pro columns in pro mode', () => {
      store.mode.set('pro');
      store.consonantGrid.set({
        status: 'success',
        items: [consonantRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const thead = fixture.nativeElement.querySelector('thead tr');
      const headers = thead.querySelectorAll('th');
      const headerTexts = Array.from(headers).map((h) => (h as HTMLElement).textContent?.trim());
      expect(headerTexts).toContain('Номер');
      expect(headerTexts).toContain('X-SAMPA');
    });

    it('renders pro columns data in pro mode', () => {
      store.mode.set('pro');
      store.consonantGrid.set({
        status: 'success',
        items: [consonantRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const tbody = fixture.nativeElement.querySelector('tbody tr');
      const cells = tbody.querySelectorAll('td');
      const cellTexts = Array.from(cells).map((c) => (c as HTMLElement).textContent?.trim());
      expect(cellTexts).toContain('1');
      expect(cellTexts).toContain('k');
    });

    it('renders empty fallback for null ipaNumber', () => {
      const rowWithoutNumber: IpaConsonantGridRow = {
        ...consonantRow,
        ipaNumber: null,
      };
      store.consonantGrid.set({
        status: 'success',
        items: [rowWithoutNumber],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const tbody = fixture.nativeElement.querySelector('tbody tr');
      const cells = tbody.querySelectorAll('td');
      const cellTexts = Array.from(cells).map((c) => (c as HTMLElement).textContent?.trim());
      expect(cellTexts).toContain('—');
    });

    it('renders mobile cards component', () => {
      store.consonantGrid.set({
        status: 'success',
        items: [consonantRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaConsonantGridComponent);
      fixture.detectChanges();

      const mobileCards = fixture.nativeElement.querySelector('app-ipa-symbol-cards');
      expect(mobileCards).toBeTruthy();
    });
  });
});
