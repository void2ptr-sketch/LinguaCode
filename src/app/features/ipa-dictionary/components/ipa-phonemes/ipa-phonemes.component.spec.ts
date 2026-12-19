import { ScrollingModule } from '@angular/cdk/scrolling';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { signal } from '@angular/core';

import { IpaPhonemesComponent } from './ipa-phonemes.component';
import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import type { IpaAsyncState, IpaPhonemeRow } from '../../../../entities/ipa';

const phonemeRow: IpaPhonemeRow = {
  ipa: 'a',
  ipaNumber: 1,
  xsampa: 'a',
  phonemeType: 'Гласный',
  manner: '',
  place: '',
  voicing: '',
  nasalization: '',
  length: '',
  tonalValue: '',
  phoneticNotes: '',
};

const createMockStore = () => ({
  phonemes: signal<IpaAsyncState<IpaPhonemeRow>>({
    status: 'success',
    items: [phonemeRow],
    total: 1,
    error: null,
  }),
  selectedSymbol: signal<string | null>(null),
  mode: signal<'simple' | 'pro'>('simple'),
  loadPhonemes: vi.fn(),
  selectSymbol: vi.fn(),
  clearSymbol: vi.fn(),
});

describe('IpaPhonemesComponent', () => {
  let store: ReturnType<typeof createMockStore>;
  let component: IpaPhonemesComponent;

  beforeEach(async () => {
    store = createMockStore();

    await TestBed.configureTestingModule({
      imports: [
        IpaPhonemesComponent,
        ScrollingModule,
        IpaFilterBarComponent,
        IpaStateBlockComponent,
        IpaSymbolComponent,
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
              } as Partial<ParamMap>,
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

    const fixture = TestBed.createComponent(IpaPhonemesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('filtered', () => {
    it('returns all items when no filters are active', () => {
      expect(component.filtered()).toHaveLength(1);
      expect(component.filtered()[0]).toBe(phonemeRow);
    });

    it('filters by type', () => {
      component.type.set(['Гласный']);
      expect(component.filtered()).toHaveLength(1);

      component.type.set(['Согласный']);
      expect(component.filtered()).toHaveLength(0);
    });

    it('filters by tone', () => {
      component.tone.set(['1-й тон']);
      expect(component.filtered()).toHaveLength(0);

      component.tone.set([]);
    });

    it('filters by query', () => {
      component.query.set('a');
      expect(component.filtered()).toHaveLength(1);

      component.query.set('nonexistent');
      expect(component.filtered()).toHaveLength(0);
    });

    it('combines type and query filters', () => {
      component.type.set(['Гласный']);
      component.query.set('a');
      expect(component.filtered()).toHaveLength(1);
    });
  });

  describe('chips', () => {
    it('returns combined active filters', () => {
      component.type.set(['Гласный']);
      component.tone.set(['1-й тон']);
      expect(component.chips()).toEqual(['Гласный', '1-й тон']);
    });

    it('returns empty when no filters active', () => {
      expect(component.chips()).toEqual([]);
    });
  });

  describe('filterGroups', () => {
    it('returns type and tone groups', () => {
      const groups = component.filterGroups();
      expect(groups).toHaveLength(2);
      expect(groups[0].key).toBe('type');
      expect(groups[1].key).toBe('tone');
    });

    it('populates options from state items', () => {
      const groups = component.filterGroups();
      const typeGroup = groups.find((g) => g.key === 'type')!;
      expect(typeGroup.options).toContain('Гласный');
    });
  });

  describe('trackByIpa', () => {
    it('returns the ipa value', () => {
      expect(component.trackByIpa(0, phonemeRow)).toBe('a');
    });
  });

  describe('toggle', () => {
    it('adds a value to type filter', () => {
      component.type.set([]);
      component.toggle('type', 'Гласный');
      expect(component.type()).toEqual(['Гласный']);
    });

    it('removes a value from type filter', () => {
      component.type.set(['Гласный']);
      component.toggle('type', 'Гласный');
      expect(component.type()).toEqual([]);
    });

    it('adds a value to tone filter', () => {
      component.tone.set([]);
      component.toggle('tone', '1-й тон');
      expect(component.tone()).toEqual(['1-й тон']);
    });

    it('removes a value from tone filter', () => {
      component.tone.set(['1-й тон']);
      component.toggle('tone', '1-й тон');
      expect(component.tone()).toEqual([]);
    });
  });

  describe('reset', () => {
    it('clears all filters', () => {
      component.query.set('test');
      component.type.set(['Гласный']);
      component.tone.set(['1-й тон']);

      component.reset();

      expect(component.query()).toBe('');
      expect(component.type()).toEqual([]);
      expect(component.tone()).toEqual([]);
    });
  });

  describe('reload', () => {
    it('calls store.loadPhonemes with true', () => {
      component.reload();
      expect(store.loadPhonemes).toHaveBeenCalledWith(true);
    });
  });

  describe('selectSymbol', () => {
    it('calls store.selectSymbol', () => {
      component.selectSymbol('a');
      expect(store.selectSymbol).toHaveBeenCalledWith('a');
    });
  });

  describe('showInTable', () => {
    it('navigates to vowel grid for vowel type', async () => {
      const vowel: IpaPhonemeRow = { ...phonemeRow, phonemeType: 'Гласный' };
      const router = TestBed.inject(Router) as Router & { navigate: { mockClear: () => void } };
      router.navigate.mockClear();
      component.showInTable(vowel);
      expect(router.navigate).toHaveBeenCalledWith(['/dictionary/ipa/vowels/grid'], {
        queryParams: { symbol: 'a' },
      });
    });

    it('navigates to consonant grid for consonant type', async () => {
      const consonant: IpaPhonemeRow = { ...phonemeRow, phonemeType: 'Согласный' };
      const router = TestBed.inject(Router) as Router & { navigate: { mockClear: () => void } };
      router.navigate.mockClear();
      component.showInTable(consonant);
      expect(router.navigate).toHaveBeenCalledWith(['/dictionary/ipa/consonants/grid'], {
        queryParams: { symbol: 'a' },
      });
    });

    it('navigates to suprasegmental for unknown type', async () => {
      const other: IpaPhonemeRow = { ...phonemeRow, phonemeType: 'Длиннота' };
      const router = TestBed.inject(Router) as Router & { navigate: { mockClear: () => void } };
      router.navigate.mockClear();
      component.showInTable(other);
      expect(router.navigate).toHaveBeenCalledWith(['/dictionary/ipa/suprasegmental'], {
        queryParams: { symbol: 'a' },
      });
    });
  });

  describe('ngOnInit', () => {
    it('calls store.loadPhonemes', () => {
      expect(store.loadPhonemes).toHaveBeenCalledTimes(1);
    });
  });

  describe('template rendering', () => {
    it('renders state block for error status', () => {
      store.phonemes.set({
        status: 'error',
        items: [],
        total: 0,
        error: 'Test error',
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaPhonemesComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('error');
    });

    it('renders state block for loading status', () => {
      store.phonemes.set({
        status: 'loading',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaPhonemesComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('loading');
    });

    it('renders state block for empty results', () => {
      store.phonemes.set({
        status: 'success',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaPhonemesComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('empty');
    });

    it('renders viewport when items exist', () => {
      store.phonemes.set({
        status: 'success',
        items: [phonemeRow],
        total: 1,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaPhonemesComponent);
      fixture.detectChanges();

      const viewport = fixture.nativeElement.querySelector('cdk-virtual-scroll-viewport');
      expect(viewport).toBeTruthy();
    });
  });
});
