import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { IpaConsonantPivotComponent } from './ipa-consonant-pivot.component';
import {
  IpaHelpCardComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  IpaTableShellComponent,
  type IpaConsonantPivotRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

const makeEmptyRow = (overrides: Partial<IpaConsonantPivotRow>): IpaConsonantPivotRow => ({
  rowOrder: 0,
  manner: '',
  bilabialVl: '', bilabialVd: '',
  labiodentalVl: '', labiodentalVd: '',
  dentalVl: '', dentalVd: '',
  alveolarVl: '', alveolarVd: '',
  postalveolarVl: '', postalveolarVd: '',
  retroflexVl: '', retroflexVd: '',
  palatalVl: '', palatalVd: '',
  velarVl: '', velarVd: '',
  uvularVl: '', uvularVd: '',
  pharyngealVl: '', pharyngealVd: '',
  glottalVl: '', glottalVd: '',
  ...overrides,
});

const consonantRows: IpaConsonantPivotRow[] = [
  makeEmptyRow({
    rowOrder: 1,
    manner: 'Взрывной',
    bilabialVl: 'β', bilabialVd: 'b',
    labiodentalVd: 'v',
    alveolarVl: 't', alveolarVd: 'd',
    velarVl: 'k', velarVd: 'ɡ',
    glottalVl: 'h',
  }),
  makeEmptyRow({
    rowOrder: 2,
    manner: 'Фрикативный',
    bilabialVl: 'ɸ',
    labiodentalVl: 'f', labiodentalVd: 'v',
    alveolarVl: 's', alveolarVd: 'z',
    velarVl: 'x', velarVd: 'ɣ',
    glottalVl: 'h',
  }),
];

describe('IpaConsonantPivotComponent', () => {
  let store: {
    consonantPivot: ReturnType<typeof signal>;
    selectedSymbol: ReturnType<typeof signal>;
    mode: ReturnType<typeof signal>;
    loadConsonantPivot: ReturnType<typeof vi.fn>;
    selectSymbol: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    store = {
      consonantPivot: signal({
        status: 'success' as const,
        items: consonantRows,
        total: consonantRows.length,
      }),
      selectedSymbol: signal(null),
      mode: signal('simple' as const),
      loadConsonantPivot: vi.fn(),
      selectSymbol: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [IpaConsonantPivotComponent],
      providers: [
        { provide: IpaDictionaryStore, useValue: store },
      ],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('loads consonant pivot on init', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    expect(store.loadConsonantPivot).toHaveBeenCalled();
  });

  it('shows loading state when status is loading', () => {
    store.consonantPivot.set({ status: 'loading', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock).toBeTruthy();
    expect(stateBlock.getAttribute('status')).toBe('loading');
  });

  it('shows error state when status is error', () => {
    store.consonantPivot.set({ status: 'error', items: [], total: 0, error: 'Network error' });
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock.getAttribute('status')).toBe('error');
  });

  it('shows empty state when no rows', () => {
    store.consonantPivot.set({ status: 'success', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock.getAttribute('status')).toBe('empty');
  });

  it('renders help card', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const helpCard = fixture.nativeElement.querySelector('app-ipa-help-card');
    expect(helpCard).toBeTruthy();
    expect(helpCard.getAttribute('title')).toBe('Как читать таблицу согласных');
  });

  it('renders toolbar with onlyFilled checkbox', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const toolbar = fixture.nativeElement.querySelector('.ipa-toolbar');
    expect(toolbar).toBeTruthy();
    const checkbox = toolbar.querySelector('mat-checkbox');
    expect(checkbox).toBeTruthy();
  });

  it('filters onlyFilled correctly', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.onlyFilled.set(true);
    fixture.detectChanges();

    const rows = component.rows();
    expect(rows.length).toBe(2);
  });

  it('renders table with correct structure', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const tableShell = fixture.nativeElement.querySelector('app-ipa-table-shell');
    expect(tableShell).toBeTruthy();

    const table = fixture.nativeElement.querySelector('.ipa-table--consonant');
    expect(table).toBeTruthy();
  });

  it('renders manner column', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const mannerCells = fixture.nativeElement.querySelectorAll('.ipa-table__sticky-col');
    expect(mannerCells.length).toBeGreaterThan(0);
  });

  it('renders IPA symbols in cells', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const symbols = fixture.nativeElement.querySelectorAll('app-ipa-symbol');
    expect(symbols.length).toBeGreaterThan(0);
  });

  it('renders empty placeholders for cells without symbols', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const emptySpans = fixture.nativeElement.querySelectorAll('.ipa-table__empty');
    expect(emptySpans.length).toBeGreaterThan(0);
  });

  it('emits selectSymbol when clicking a symbol', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const symbol = 't';

    component.selectSymbol(symbol);

    expect(store.selectSymbol).toHaveBeenCalledWith(symbol);
  });

  it('reloads on retry', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.reload();

    expect(store.loadConsonantPivot).toHaveBeenCalledWith(true);
  });

  it('renders place headers with labels', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const ths = fixture.nativeElement.querySelectorAll('thead th');
    expect(ths.length).toBeGreaterThan(0);
  });

  it('renders hints in simple mode', () => {
    store.mode.set('simple');
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const hints = fixture.nativeElement.querySelectorAll('.ipa-table__hint');
    expect(hints.length).toBeGreaterThan(0);
  });

  it('renders rows sorted by rowOrder', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const rows = component.rows();

    expect(rows[0].manner).toBe('Взрывной');
    expect(rows[1].manner).toBe('Фрикативный');
  });

  it('computes places with at least one symbol', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const places = component.places();

    expect(places.length).toBeGreaterThan(0);
    const keys = places.map((p) => p.key);
    expect(keys).toContain('bilabial');
    expect(keys).toContain('alveolar');
    expect(keys).toContain('velar');
  });

  it('renders cells with correct voicing columns', () => {
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const table = fixture.nativeElement.querySelector('.ipa-table--consonant');
    const headerRows = table.querySelectorAll('thead tr');
    expect(headerRows.length).toBe(2);
  });

  it('renders symbols with selected state', () => {
    store.selectedSymbol.set('t');
    const fixture = TestBed.createComponent(IpaConsonantPivotComponent);
    fixture.detectChanges();

    const symbols = fixture.nativeElement.querySelectorAll('app-ipa-symbol');
    expect(symbols.length).toBeGreaterThan(0);
  });
});
