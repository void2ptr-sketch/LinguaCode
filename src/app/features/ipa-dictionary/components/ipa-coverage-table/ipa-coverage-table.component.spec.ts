import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { IpaCoverageTableComponent } from './ipa-coverage-table.component';
import {
  IpaDetailPanelComponent,
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  matchesIpaQuery,
  type IpaCoverageRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

const coverageRows: IpaCoverageRow[] = [
  { glyph: 'a', letterClass: 'vowel', usedTimes: 100 },
  { glyph: 'b', letterClass: 'consonant', usedTimes: 50 },
  { glyph: 'c', letterClass: 'rare', usedTimes: 0 },
];

describe('IpaCoverageTableComponent', () => {
  let store: {
    coverage: ReturnType<typeof signal>;
    clearSymbol: ReturnType<typeof vi.fn>;
    loadCoverage: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    store = {
      coverage: signal({
        status: 'success' as const,
        items: coverageRows,
        total: coverageRows.length,
      }),
      clearSymbol: vi.fn(),
      loadCoverage: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [IpaCoverageTableComponent],
      providers: [
        { provide: IpaDictionaryStore, useValue: store },
        provideRouter([]),
      ],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('calls clearSymbol and loadCoverage on init', () => {
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    expect(store.clearSymbol).toHaveBeenCalled();
    expect(store.loadCoverage).toHaveBeenCalled();
  });

  it('shows loading state when status is loading', () => {
    store.coverage.set({ status: 'loading', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock).toBeTruthy();
    expect(stateBlock.getAttribute('status')).toBe('loading');
  });

  it('shows error state when status is error', () => {
    store.coverage.set({ status: 'error', items: [], total: 0, error: 'Network error' });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock).toBeTruthy();
    expect(stateBlock.getAttribute('status')).toBe('error');
  });

  it('shows empty state when no filtered rows', () => {
    store.coverage.set({ status: 'success', items: [], total: 0 });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock).toBeTruthy();
    expect(stateBlock.getAttribute('status')).toBe('empty');
  });

  it('renders filter bar', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const filterBar = fixture.nativeElement.querySelector('app-ipa-filter-bar');
    expect(filterBar).toBeTruthy();
  });

  it('renders toolbar with checkbox and summary', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const toolbar = fixture.nativeElement.querySelector('.ipa-toolbar');
    expect(toolbar).toBeTruthy();
    expect(toolbar.querySelector('.ipa-toolbar__summary')?.textContent).toContain('Используется');
  });

  it('shows used count correctly', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.usedCount()).toBe(2); // a and b are used, c is not
  });

  it('filters by onlyUnused', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.onlyUnused.set(true);
    fixture.detectChanges();

    expect(component.filtered().length).toBe(1);
    expect(component.filtered()[0].glyph).toBe('c');
  });

  it('filters by query', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.query.set('rare');
    fixture.detectChanges();

    expect(component.filtered().length).toBe(1);
    expect(component.filtered()[0].glyph).toBe('c');
  });

  it('sorts by usedTimes ascending then glyph', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const filtered = component.filtered();

    expect(filtered[0].glyph).toBe('c'); // 0 usedTimes
    expect(filtered[1].glyph).toBe('b'); // 50 usedTimes
    expect(filtered[2].glyph).toBe('a'); // 100 usedTimes
  });

  it('selects and deselects a row', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(coverageRows[0]);

    expect(component.selected()).toBe(coverageRows[0]);
    expect(component.isSelected(coverageRows[0])).toBe(true);
    expect(component.isSelected(coverageRows[1])).toBe(false);

    component.selectRow(null);
    expect(component.selected()).toBeNull();
  });

  it('highlights the selected row', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(coverageRows[0]);
    fixture.detectChanges();

    const selectedRows = fixture.nativeElement.querySelectorAll('.ipa-coverage__row.is-selected');
    expect(selectedRows.length).toBe(1);
  });

  it('shows detail panel when a row is selected', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(coverageRows[0]);
    fixture.detectChanges();

    const detailPanel = fixture.nativeElement.querySelector('app-ipa-detail-panel');
    expect(detailPanel).toBeTruthy();
  });

  it('hides detail panel when no row is selected', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const detailPanel = fixture.nativeElement.querySelector('app-ipa-detail-panel');
    expect(detailPanel).toBeNull();
  });

  it('resets filters', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.query.set('test');
    component.onlyUnused.set(true);

    component.reset();

    expect(component.query()).toBe('');
    expect(component.onlyUnused()).toBe(false);
  });

  it('reloads coverage on retry', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.reload();

    expect(store.loadCoverage).toHaveBeenCalledWith(true);
  });

  it('renders table with glyph and class columns', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.ipa-coverage__row');
    expect(rows.length).toBe(3);
  });

  it('shows used times for non-zero values', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const cells = fixture.nativeElement.querySelectorAll('td:nth-child(3)');
    // Rows are sorted by usedTimes ascending: c(0), b(50), a(100)
    expect(cells[1].textContent).toContain('50');
    expect(cells[2].textContent).toContain('100');
  });

  it('shows "0 · не используется" for zero usedTimes', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const unusedCell = fixture.nativeElement.querySelector('.ipa-coverage__unused');
    expect(unusedCell).toBeTruthy();
    expect(unusedCell.textContent).toBe('0 · не используется');
  });

  it('renders glyph link when glyph is present', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('.ipa-coverage__link');
    expect(links.length).toBe(3); // all rows have glyphs
  });

  it('renders detail list with glyph info', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(coverageRows[0]);
    fixture.detectChanges();

    const detailList = fixture.nativeElement.querySelector('.ipa-detail-list');
    expect(detailList).toBeTruthy();

    const dts = detailList!.querySelectorAll('dt');
    const dds = detailList!.querySelectorAll('dd');
    expect(dts.length).toBe(2);
    expect(dds.length).toBe(2);
  });

  it('renders detail actions with links when glyph is present', () => {
    store.coverage.set({ status: 'success', items: coverageRows, total: coverageRows.length });
    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(coverageRows[0]);
    fixture.detectChanges();

    const actions = fixture.nativeElement.querySelector('.ipa-detail-actions');
    expect(actions).toBeTruthy();

    const buttons = actions!.querySelectorAll('a[mat-stroked-button], a[mat-button]');
    expect(buttons.length).toBe(2);
  });

  it('handles empty glyph gracefully', () => {
    const rows: IpaCoverageRow[] = [
      { glyph: '', letterClass: 'unknown', usedTimes: 0 },
    ];
    store.coverage.set({ status: 'success', items: rows, total: 1 });

    const fixture = TestBed.createComponent(IpaCoverageTableComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(rows[0]);
    fixture.detectChanges();

    const detailPanel = fixture.nativeElement.querySelector('app-ipa-detail-panel');
    expect(detailPanel).toBeTruthy();
  });
});
