import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { signal } from '@angular/core';

import { IpaVowelGridComponent } from './ipa-vowel-grid.component';
import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  IpaTableShellComponent,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import { IpaSymbolCardsComponent } from '../ipa-symbol-cards/ipa-symbol-cards.component';
import type { IpaAsyncState, IpaVowelGridRow } from '../../../../entities/ipa';

const vowelRow: IpaVowelGridRow = {
  ipa: 'i',
  ipaNumber: 1,
  xsampa: 'i',
  height: 'Верхний',
  backness: 'Передний',
  roundedness: 'Неогубленный',
  nasalization: '',
  length: '',
  phoneticNotes: '',
};

const createMockStore = () => ({
  vowelGrid: signal<IpaAsyncState<IpaVowelGridRow>>({
    status: 'success',
    items: [vowelRow],
    total: 1,
    error: null,
  }),
  selectedSymbol: signal<string | null>(null),
  mode: signal<'simple' | 'pro'>('simple'),
  loadVowelGrid: vi.fn(),
  selectSymbol: vi.fn(),
  clearSymbol: vi.fn(),
});

describe('IpaVowelGridComponent', () => {
  let store: ReturnType<typeof createMockStore>;
  let component: IpaVowelGridComponent;

  beforeEach(async () => {
    store = createMockStore();

    await TestBed.configureTestingModule({
      imports: [
        IpaVowelGridComponent,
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

    const fixture = TestBed.createComponent(IpaVowelGridComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('filtered', () => {
    it('returns all items when no filters are active', () => {
      expect(component.filtered()).toHaveLength(1);
      expect(component.filtered()[0]).toBe(vowelRow);
    });

    it('filters by height', () => {
      component.height.set(['Верхний']);
      expect(component.filtered()).toHaveLength(1);

      component.height.set(['Нижний']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by backness', () => {
      component.backness.set(['Передний']);
      expect(component.filtered()).toHaveLength(1);

      component.backness.set(['Задний']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by roundedness', () => {
      component.roundedness.set(['Неогубленный']);
      expect(component.filtered()).toHaveLength(1);

      component.roundedness.set(['Огубленный']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by query', () => {
      component.query.set('i');
      expect(component.filtered()).toHaveLength(1);

      component.query.set('nonexistent');
      expect(component.filtered()).toHaveLength(0);
    });

    it('combines height and backness filters', () => {
      component.height.set(['Верхний']);
      component.backness.set(['Передний']);
      expect(component.filtered()).toHaveLength(1);
    });
  });

  describe('chips', () => {
    it('returns combined active filters', () => {
      component.height.set(['Верхний']);
      component.backness.set(['Передний']);
      component.roundedness.set(['Неогубленный']);
      expect(component.chips()).toEqual(['Верхний', 'Передний', 'Неогубленный']);
    });

    it('returns empty when no filters active', () => {
      expect(component.chips()).toEqual([]);
    });
  });

  describe('filterGroups', () => {
    it('returns height, backness, and roundedness groups', () => {
      const groups = component.filterGroups();
      expect(groups).toHaveLength(3);
      expect(groups[0].key).toBe('height');
      expect(groups[1].key).toBe('backness');
      expect(groups[2].key).toBe('roundedness');
    });

    it('populates options from state items', () => {
      const groups = component.filterGroups();
      const heightGroup = groups.find((g) => g.key === 'height')!;
      expect(heightGroup.options).toContain('Верхний');
    });
  });

  describe('mobileCards', () => {
    it('maps filtered items to card format', () => {
      const cards = component.mobileCards();
      expect(cards).toHaveLength(1);
      expect(cards[0].symbol).toBe('i');
      expect(cards[0].meta).toContain('Верхний');
    });

    it('excludes empty fields from meta', () => {
      const rowWithEmptyNotes: IpaVowelGridRow = {
        ...vowelRow,
        phoneticNotes: '',
      };
      store.vowelGrid.set({
        status: 'success',
        items: [rowWithEmptyNotes],
        total: 1,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      const freshComponent = fixture.componentInstance;
      fixture.detectChanges();

      const cards = freshComponent.mobileCards();
      expect(cards[0].notes).toBe('');
    });
  });

  describe('toggle', () => {
    it('adds a value to height filter', () => {
      component.height.set([]);
      component.toggle('height', 'Верхний');
      expect(component.height()).toEqual(['Верхний']);
    });

    it('removes a value from height filter', () => {
      component.height.set(['Верхний']);
      component.toggle('height', 'Верхний');
      expect(component.height()).toEqual([]);
    });

    it('adds a value to backness filter', () => {
      component.backness.set([]);
      component.toggle('backness', 'Передний');
      expect(component.backness()).toEqual(['Передний']);
    });

    it('removes a value from backness filter', () => {
      component.backness.set(['Передний']);
      component.toggle('backness', 'Передний');
      expect(component.backness()).toEqual([]);
    });

    it('adds a value to roundedness filter', () => {
      component.roundedness.set([]);
      component.toggle('roundedness', 'Неогубленный');
      expect(component.roundedness()).toEqual(['Неогубленный']);
    });

    it('removes a value from roundedness filter', () => {
      component.roundedness.set(['Неогубленный']);
      component.toggle('roundedness', 'Неогубленный');
      expect(component.roundedness()).toEqual([]);
    });
  });

  describe('reset', () => {
    it('clears all filters', () => {
      component.query.set('test');
      component.height.set(['Верхний']);
      component.backness.set(['Передний']);
      component.roundedness.set(['Неогубленный']);

      component.reset();

      expect(component.query()).toBe('');
      expect(component.height()).toEqual([]);
      expect(component.backness()).toEqual([]);
      expect(component.roundedness()).toEqual([]);
    });
  });

  describe('reload', () => {
    it('calls store.loadVowelGrid with true', () => {
      component.reload();
      expect(store.loadVowelGrid).toHaveBeenCalledWith(true);
    });
  });

  describe('selectSymbol', () => {
    it('calls store.selectSymbol', () => {
      component.selectSymbol('i');
      expect(store.selectSymbol).toHaveBeenCalledWith('i');
    });
  });

  describe('showInPivot', () => {
    it('navigates to pivot with symbol query', async () => {
      const router = TestBed.inject(Router);
      await component.showInPivot('i');
      expect(router.navigate).toHaveBeenCalledWith(['/dictionary/ipa/vowels/pivot'], {
        queryParams: { symbol: 'i' },
      });
    });
  });

  describe('ngOnInit', () => {
    it('calls store.loadVowelGrid', () => {
      expect(store.loadVowelGrid).toHaveBeenCalledTimes(1);
    });
  });

  describe('template rendering', () => {
    it('renders state block for error status', () => {
      store.vowelGrid.set({
        status: 'error',
        items: [],
        total: 0,
        error: 'Test error',
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('error');
    });

    it('renders state block for loading status', () => {
      store.vowelGrid.set({
        status: 'loading',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('loading');
    });

    it('renders state block for empty results', () => {
      store.vowelGrid.set({
        status: 'success',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('empty');
    });

    it('renders table when items exist', () => {
      store.vowelGrid.set({
        status: 'success',
        items: [vowelRow],
        total: 1,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const table = fixture.nativeElement.querySelector('table');
      expect(table).toBeTruthy();
    });

    it('renders pro columns in pro mode', () => {
      store.mode.set('pro');
      store.vowelGrid.set({
        status: 'success',
        items: [vowelRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const thead = fixture.nativeElement.querySelector('thead tr');
      const headers = thead.querySelectorAll('th');
      const headerTexts = Array.from(headers).map((h) => (h as HTMLElement).textContent?.trim());
      expect(headerTexts).toContain('Номер');
      expect(headerTexts).toContain('X-SAMPA');
    });

    it('renders pro columns data in pro mode', () => {
      store.mode.set('pro');
      store.vowelGrid.set({
        status: 'success',
        items: [vowelRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const tbody = fixture.nativeElement.querySelector('tbody tr');
      const cells = tbody.querySelectorAll('td');
      const cellTexts = Array.from(cells).map((c) => (c as HTMLElement).textContent?.trim());
      expect(cellTexts).toContain('1');
      expect(cellTexts).toContain('i');
    });

    it('renders empty fallback for null ipaNumber', () => {
      const rowWithoutNumber: IpaVowelGridRow = {
        ...vowelRow,
        ipaNumber: null,
      };
      store.vowelGrid.set({
        status: 'success',
        items: [rowWithoutNumber],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const tbody = fixture.nativeElement.querySelector('tbody tr');
      const cells = tbody.querySelectorAll('td');
      const cellTexts = Array.from(cells).map((c) => (c as HTMLElement).textContent?.trim());
      expect(cellTexts).toContain('—');
    });

    it('renders mobile cards component', () => {
      store.vowelGrid.set({
        status: 'success',
        items: [vowelRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaVowelGridComponent);
      fixture.detectChanges();

      const mobileCards = fixture.nativeElement.querySelector('app-ipa-symbol-cards');
      expect(mobileCards).toBeTruthy();
    });
  });
});
