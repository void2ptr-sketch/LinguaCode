import { TestBed } from '@angular/core/testing';
import { RouterLink, provideRouter } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { signal } from '@angular/core';

import { IpaOrphanListComponent } from './ipa-orphan-list.component';
import {
  IpaDetailPanelComponent,
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaTableShellComponent,
  IpaTermComponent,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import type { IpaAsyncState, IpaOrphanRow } from '../../../../entities/ipa';

const orphanRow: IpaOrphanRow = {
  langBcp47: 'zh',
  phonemeId: 1,
  ipa: 'ʂ',
  unknownSymbols: 'ʂ',
  decomposition: 's,+',
};

const createMockStore = () => ({
  orphans: signal<IpaAsyncState<IpaOrphanRow>>({
    status: 'success',
    items: [orphanRow],
    total: 1,
    error: null,
  }),
  clearSymbol: vi.fn(),
  loadOrphans: vi.fn(),
  selectSymbol: vi.fn(),
});

describe('IpaOrphanListComponent', () => {
  let store: ReturnType<typeof createMockStore>;
  let component: IpaOrphanListComponent;

  beforeEach(async () => {
    store = createMockStore();

    await TestBed.configureTestingModule({
      imports: [
        IpaOrphanListComponent,
        RouterLink,
        MatButtonModule,
        MatIconModule,
        IpaDetailPanelComponent,
        IpaFilterBarComponent,
        IpaStateBlockComponent,
        IpaTableShellComponent,
        IpaTermComponent,
      ],
      providers: [
        { provide: IpaDictionaryStore, useValue: store },
        provideRouter([]),
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(IpaOrphanListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('filtered', () => {
    it('returns all items when no filters are active', () => {
      expect(component.filtered()).toHaveLength(1);
      expect(component.filtered()[0]).toBe(orphanRow);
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
  });

  describe('languages', () => {
    it('returns unique languages from items', () => {
      const langs = component.languages();
      expect(langs).toContain('zh');
    });

    it('returns empty array when no items', () => {
      store.orphans.set({
        status: 'success',
        items: [],
        total: 0,
        error: null,
      });

      const langs = component.languages();
      expect(langs).toEqual([]);
    });
  });

  describe('selectRow / isSelected', () => {
    it('selects a row and marks it as selected', () => {
      component.selectRow(orphanRow);
      expect(component.selected()).toBe(orphanRow);
      expect(component.isSelected(orphanRow)).toBe(true);
    });

    it('returns false for different row', () => {
      component.selectRow(orphanRow);
      const otherRow: IpaOrphanRow = {
        ...orphanRow,
        ipa: 'x',
        unknownSymbols: 'x',
      };
      expect(component.isSelected(otherRow)).toBe(false);
    });

    it('deselects when null is passed', () => {
      component.selectRow(orphanRow);
      component.selectRow(null);
      expect(component.selected()).toBeNull();
    });
  });

  describe('coverageQuery', () => {
    it('returns unknownSymbols when present', () => {
      expect(component.coverageQuery(orphanRow)).toBe('ʂ');
    });

    it('falls back to ipa when unknownSymbols is empty', () => {
      const row: IpaOrphanRow = {
        ...orphanRow,
        unknownSymbols: '',
      };
      expect(component.coverageQuery(row)).toBe('ʂ');
    });

    it('returns empty string when both are empty', () => {
      const row: IpaOrphanRow = {
        ...orphanRow,
        unknownSymbols: '',
        ipa: '',
      };
      expect(component.coverageQuery(row)).toBe('');
    });
  });

  describe('decompositionTokens', () => {
    it('splits decomposition by whitespace and comma', () => {
      const tokens = component.decompositionTokens(orphanRow);
      expect(tokens).toEqual(['s']);
    });

    it('trims and filters empty tokens', () => {
      const row: IpaOrphanRow = {
        ...orphanRow,
        decomposition: 'a ,  b ,  ',
      };
      const tokens = component.decompositionTokens(row);
      expect(tokens).toEqual(['a', 'b']);
    });

    it('returns empty array for empty decomposition', () => {
      const row: IpaOrphanRow = {
        ...orphanRow,
        decomposition: '',
      };
      const tokens = component.decompositionTokens(row);
      expect(tokens).toEqual([]);
    });
  });

  describe('toggleLang', () => {
    it('adds a language when not selected', () => {
      component.lang.set([]);
      component.toggleLang('zh');
      expect(component.lang()).toEqual(['zh']);
    });

    it('removes a language when selected', () => {
      component.lang.set(['zh']);
      component.toggleLang('zh');
      expect(component.lang()).toEqual([]);
    });

    it('supports multiple languages', () => {
      component.lang.set(['zh']);
      component.toggleLang('en');
      expect(component.lang()).toEqual(['zh', 'en']);
    });
  });

  describe('reset', () => {
    it('clears all filters', () => {
      component.query.set('test');
      component.lang.set(['zh']);

      component.reset();

      expect(component.query()).toBe('');
      expect(component.lang()).toEqual([]);
    });
  });

  describe('reload', () => {
    it('calls store.loadOrphans with true', () => {
      component.reload();
      expect(store.loadOrphans).toHaveBeenCalledWith(true);
    });
  });

  describe('ngOnInit', () => {
    it('calls store.clearSymbol and store.loadOrphans', () => {
      expect(store.clearSymbol).toHaveBeenCalledTimes(1);
      expect(store.loadOrphans).toHaveBeenCalledTimes(1);
    });
  });

  describe('template rendering', () => {
    it('renders state block for error status', () => {
      store.orphans.set({
        status: 'error',
        items: [],
        total: 0,
        error: 'Test error',
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('error');
    });

    it('renders state block for loading status', () => {
      store.orphans.set({
        status: 'loading',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('loading');
    });

    it('renders empty state with custom text', () => {
      store.orphans.set({
        status: 'success',
        items: [],
        total: 0,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
      expect(stateBlock).toBeTruthy();
      expect(stateBlock.getAttribute('status')).toBe('empty');
    });

    it('renders table when items exist', () => {
      store.orphans.set({
        status: 'success',
        items: [orphanRow],
        total: 1,
        error: null,
      });
      TestBed.flushEffects();

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const table = fixture.nativeElement.querySelector('table');
      expect(table).toBeTruthy();
    });

    it('renders detail panel when a row is selected', () => {
      store.orphans.set({
        status: 'success',
        items: [orphanRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      const freshComponent = fixture.componentInstance;
      fixture.detectChanges();

      freshComponent.selectRow(orphanRow);
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector('app-ipa-detail-panel');
      expect(panel).toBeTruthy();
    });

    it('renders unknown symbols warning when present', () => {
      store.orphans.set({
        status: 'success',
        items: [orphanRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const warning = fixture.nativeElement.querySelector('.ipa-orphan__unknown');
      expect(warning).toBeTruthy();
    });

    it('renders dash when unknownSymbols is empty', () => {
      const row: IpaOrphanRow = {
        ...orphanRow,
        unknownSymbols: '',
      };
      store.orphans.set({
        status: 'success',
        items: [row],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const cells = fixture.nativeElement.querySelectorAll('tbody td');
      const unknownCell = cells[3];
      expect(unknownCell.textContent).toContain('—');
    });

    it('renders decomposition tokens', () => {
      store.orphans.set({
        status: 'success',
        items: [orphanRow],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const tokens = fixture.nativeElement.querySelectorAll('.ipa-orphan__token');
      expect(tokens.length).toBeGreaterThan(0);
    });

    it('renders dash for empty decomposition', () => {
      const row: IpaOrphanRow = {
        ...orphanRow,
        decomposition: '',
      };
      store.orphans.set({
        status: 'success',
        items: [row],
        total: 1,
        error: null,
      });

      const fixture = TestBed.createComponent(IpaOrphanListComponent);
      fixture.detectChanges();

      const cells = fixture.nativeElement.querySelectorAll('tbody td');
      const decompCell = cells[4];
      expect(decompCell.textContent).toContain('—');
    });
  });
});
