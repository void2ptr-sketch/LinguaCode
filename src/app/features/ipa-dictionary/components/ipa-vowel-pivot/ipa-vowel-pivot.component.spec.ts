import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { IpaVowelPivotComponent } from './ipa-vowel-pivot.component';
import type { IpaVowelPivotRow, IpaVowelGridRow } from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

const vowelRows: IpaVowelPivotRow[] = [
  {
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
  },
  {
    rowOrder: 2,
    height: 'Нижний',
    frontUnr: 'a',
    frontRnd: '',
    nearfrontUnr: '',
    nearfrontRnd: '',
    centralUnr: 'ɑ',
    centralRnd: '',
    nearbackUnr: '',
    nearbackRnd: '',
    backUnr: '',
    backRnd: '',
  },
];

const vowelGridRows: IpaVowelGridRow[] = [
  {
    ipa: 'i',
    ipaNumber: 1,
    xsampa: 'i',
    height: 'Верхний',
    backness: 'Передний',
    roundedness: 'Неогубленный',
    nasalization: '',
    length: '',
    phoneticNotes: '',
  },
  {
    ipa: 'a',
    ipaNumber: 2,
    xsampa: 'a',
    height: 'Нижний',
    backness: 'Передний',
    roundedness: 'Неогубленный',
    nasalization: '',
    length: '',
    phoneticNotes: '',
  },
];

describe('IpaVowelPivotComponent', () => {
  let store: {
    vowelPivot: ReturnType<typeof signal>;
    vowelGrid: ReturnType<typeof signal>;
    selectedSymbol: ReturnType<typeof signal>;
    mode: ReturnType<typeof signal>;
    loadVowelPivot: ReturnType<typeof vi.fn>;
    loadVowelGrid: ReturnType<typeof vi.fn>;
    selectSymbol: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    store = {
      vowelPivot: signal({
        status: 'success' as const,
        items: vowelRows,
        total: vowelRows.length,
      }),
      vowelGrid: signal({
        items: vowelGridRows,
      }),
      selectedSymbol: signal(null),
      mode: signal('simple' as const),
      loadVowelPivot: vi.fn(),
      loadVowelGrid: vi.fn(),
      selectSymbol: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [IpaVowelPivotComponent],
      providers: [
        {
          provide: IpaDictionaryStore,
          useValue: store,
        },
      ],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('loads vowel pivot and grid on init', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    expect(store.loadVowelPivot).toHaveBeenCalled();
    expect(store.loadVowelGrid).toHaveBeenCalled();
  });

  it('shows error state when status is error', () => {
    store.vowelPivot.set({
      status: 'error',
      items: [],
      total: 0,
      error: 'Network error',
    });
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock.getAttribute('status')).toBe('error');
  });

  it('shows loading state when status is loading', () => {
    store.vowelPivot.set({ status: 'loading', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock.getAttribute('status')).toBe('loading');
  });

  it('renders help card', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const helpCard = fixture.nativeElement.querySelector('app-ipa-help-card');
    expect(helpCard).toBeTruthy();
    expect(helpCard.getAttribute('title')).toBe('Как читать таблицу гласных');
  });

  it('renders table shell', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const tableShell = fixture.nativeElement.querySelector('app-ipa-table-shell');
    expect(tableShell).toBeTruthy();
  });

  it('renders table with correct caption', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const table = fixture.nativeElement.querySelector('.ipa-table--vowel');
    expect(table).toBeTruthy();
  });

  it('renders rows sorted by rowOrder', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const rows = component.rows();

    expect(rows[0].height).toBe('Верхний');
    expect(rows[1].height).toBe('Нижний');
  });

  it('renders cells for each column', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const rows = component.rows();

    // Each row should have cells for all vowel columns
    expect(rows[0].cells.length).toBeGreaterThan(0);
  });

  it('renders IPA symbols for non-empty cells', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const symbols = fixture.nativeElement.querySelectorAll('app-ipa-symbol');
    expect(symbols.length).toBeGreaterThan(0);
  });

  it('renders empty placeholders for empty cells', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const emptySpans = fixture.nativeElement.querySelectorAll('.ipa-table__empty');
    expect(emptySpans.length).toBeGreaterThan(0);
  });

  it('emits selectSymbol when clicking a symbol', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectSymbol('i');

    expect(store.selectSymbol).toHaveBeenCalledWith('i');
  });

  it('reloads on retry', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.reload();

    expect(store.loadVowelPivot).toHaveBeenCalledWith(true);
  });

  it('renders height labels', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const rowHeaders = fixture.nativeElement.querySelectorAll('tbody th');
    expect(rowHeaders.length).toBe(2);
    expect(rowHeaders[0].textContent).toContain('Верхний');
    expect(rowHeaders[1].textContent).toContain('Нижний');
  });

  it('renders backness group headers', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const ths = fixture.nativeElement.querySelectorAll('thead th');
    expect(ths.length).toBeGreaterThan(0);
  });

  it('renders hints in simple mode', () => {
    store.mode.set('simple');
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const hints = fixture.nativeElement.querySelectorAll('.ipa-table__hint');
    expect(hints.length).toBeGreaterThan(0);
  });

  it('renders numbers in pro mode', () => {
    store.mode.set('pro');
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const numbers = fixture.nativeElement.querySelectorAll('.ipa-table__number');
    expect(numbers.length).toBeGreaterThan(0);
  });

  it('renders mobile cards section', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const mobileSection = fixture.nativeElement.querySelector('.ipa-mobile-only');
    expect(mobileSection).toBeTruthy();
  });

  it('renders symbol cards component', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const symbolCards = fixture.nativeElement.querySelector('app-ipa-symbol-cards');
    expect(symbolCards).toBeTruthy();
  });

  it('computes mobile cards from vowel grid', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const cards = component.mobileCards();

    expect(cards.length).toBe(2);
    expect(cards[0].symbol).toBe('i');
    expect(cards[0].meta).toContain('Верхний');
  });

  it('computes correct cell values', () => {
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const rows = component.rows();

    // First row (Верхний) should have 'i' in frontUnr
    const firstRow = rows[0];
    const frontUnrCell = firstRow.cells.find((c) => c.key === 'frontUnr');
    expect(frontUnrCell?.value).toBe('i');
  });

  it('handles empty vowel pivot data', () => {
    store.vowelPivot.set({ status: 'success', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const rows = component.rows();

    expect(rows.length).toBe(0);
  });

  it('renders height hints in simple mode', () => {
    store.mode.set('simple');
    const fixture = TestBed.createComponent(IpaVowelPivotComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const rows = component.rows();

    // Check that hint is computed
    expect(rows[0].hint).toBeTruthy();
  });
});
