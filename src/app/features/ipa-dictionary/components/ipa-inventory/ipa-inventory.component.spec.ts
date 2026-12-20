import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';

import { IpaInventoryComponent } from './ipa-inventory.component';
import { type IpaGlyphRow } from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

const glyphRows: IpaGlyphRow[] = [
  { glyph: 'a', letterClass: 'vowel' },
  { glyph: 'b', letterClass: 'consonant' },
  { glyph: 'c', letterClass: 'rare' },
  { glyph: 'd', letterClass: 'vowel' },
];

describe('IpaInventoryComponent', () => {
  let store: {
    inventory: ReturnType<typeof signal>;
    selectedSymbol: ReturnType<typeof signal>;
    loadInventory: ReturnType<typeof vi.fn>;
    selectSymbol: ReturnType<typeof vi.fn>;
  };
  let routerNavigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    routerNavigate = vi.fn();
    store = {
      inventory: signal({
        status: 'success' as const,
        items: glyphRows,
        total: glyphRows.length,
      }),
      selectedSymbol: signal<string | null>(null),
      loadInventory: vi.fn(),
      selectSymbol: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [IpaInventoryComponent],
      providers: [
        { provide: IpaDictionaryStore, useValue: store },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: new URLSearchParams() } },
        },
        { provide: Router, useValue: { navigate: routerNavigate } },
      ],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('loads inventory on init', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    expect(store.loadInventory).toHaveBeenCalled();
  });

  it('shows loading state when status is loading', () => {
    store.inventory.set({ status: 'loading', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock.getAttribute('status')).toBe('loading');
  });

  it('shows error state when status is error', () => {
    store.inventory.set({ status: 'error', items: [], total: 0, error: 'Network error' });
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock.getAttribute('status')).toBe('error');
  });

  it('shows empty state when no filtered rows', () => {
    store.inventory.set({ status: 'success', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock.getAttribute('status')).toBe('empty');
  });

  it('renders filter bar', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const filterBar = fixture.nativeElement.querySelector('app-ipa-filter-bar');
    expect(filterBar).toBeTruthy();
  });

  it('renders class filter chips', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const chips = fixture.nativeElement.querySelectorAll('.ipa-filter-chip');
    expect(chips.length).toBe(3); // vowel, consonant, rare
  });

  it('computes unique classes', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const classes = component.classes();

    expect(classes).toContain('vowel');
    expect(classes).toContain('consonant');
    expect(classes).toContain('rare');
  });

  it('groups glyphs by class', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const groups = component.groups();

    expect(groups.length).toBe(3);
    const vowelGroup = groups.find((g) => g.label === 'vowel');
    expect(vowelGroup?.items.length).toBe(2); // a and d
  });

  it('filters by query', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.query.set('vowel');
    fixture.detectChanges();

    const filtered = component.filtered();
    expect(filtered.length).toBe(2);
  });

  it('filters by letter class', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.letterClass.set(['vowel']);
    fixture.detectChanges();

    const filtered = component.filtered();
    expect(filtered.length).toBe(2);
    expect(filtered.every((r) => r.letterClass === 'vowel')).toBe(true);
  });

  it('toggles letter class', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.toggleClass('vowel');

    expect(component.letterClass()).toContain('vowel');

    component.toggleClass('vowel');
    expect(component.letterClass()).not.toContain('vowel');
  });

  it('resets filters', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.query.set('test');
    component.letterClass.set(['vowel']);

    component.reset();

    expect(component.query()).toBe('');
    expect(component.letterClass()).toEqual([]);
  });

  it('reloads inventory on retry', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.reload();

    expect(store.loadInventory).toHaveBeenCalledWith(true);
  });

  it('selects symbol via store', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectSymbol('a');

    expect(store.selectSymbol).toHaveBeenCalledWith('a');
  });

  it('renders glyph grid cells', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const cells = fixture.nativeElement.querySelectorAll('.ipa-glyph-grid__cell');
    expect(cells.length).toBe(4);
  });

  it('renders IPA symbols in grid cells', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const symbols = fixture.nativeElement.querySelectorAll('app-ipa-symbol');
    expect(symbols.length).toBe(4);
  });

  it('marks selected glyph as selected', () => {
    store.selectedSymbol.set('a');
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const cells = fixture.nativeElement.querySelectorAll('.ipa-glyph-grid__cell.is-selected');
    expect(cells.length).toBe(1);
  });

  it('renders class labels under glyphs', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const classLabels = fixture.nativeElement.querySelectorAll('.ipa-glyph-grid__class');
    expect(classLabels.length).toBe(4);
  });

  it('renders phonemes navigation button', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button[mat-stroked-button]');
    expect(button).toBeTruthy();
    expect(button.textContent).toContain('Перейти в каталог фонем');
  });

  it('navigates to phonemes on button click', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button[mat-stroked-button]');
    button.click();

    expect(routerNavigate).toHaveBeenCalledWith(['/dictionary/ipa/phonemes']);
  });

  it('handles glyphs without class', () => {
    const rows: IpaGlyphRow[] = [{ glyph: 'x', letterClass: '' }];
    store.inventory.set({ status: 'success', items: rows, total: 1 });

    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const groups = component.groups();

    const noClassGroup = groups.find((g) => g.label === 'Без класса');
    expect(noClassGroup).toBeTruthy();
    expect(noClassGroup!.items[0].glyph).toBe('x');
  });

  it('updates query params on query change', () => {
    const fixture = TestBed.createComponent(IpaInventoryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.query.set('test');
    fixture.detectChanges();

    expect(routerNavigate).toHaveBeenCalled();
  });
});
