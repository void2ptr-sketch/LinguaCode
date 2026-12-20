import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { IpaCheckSummaryComponent } from './ipa-check-summary.component';
import {
  IpaDetailPanelComponent,
  IpaStateBlockComponent,
  IpaTableShellComponent,
  IpaTermComponent,
  type IpaOrthographyReportRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

const mockRows: IpaOrthographyReportRow[] = [
  { langBcp47: 'en', total: 100, exact: 80, composite: 10, orphan: 10, wellFormedPct: 90 },
  { langBcp47: 'zh', total: 200, exact: 150, composite: 20, orphan: 30, wellFormedPct: 85 },
  { langBcp47: 'ja', total: 50, exact: 40, composite: 5, orphan: 5, wellFormedPct: 90 },
];

describe('IpaCheckSummaryComponent', () => {
  let store: {
    checkSummary: ReturnType<typeof signal>;
    clearSymbol: ReturnType<typeof vi.fn>;
    loadCheckSummary: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    store = {
      checkSummary: signal({
        status: 'success' as const,
        items: mockRows,
      }),
      clearSymbol: vi.fn(),
      loadCheckSummary: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [IpaCheckSummaryComponent],
      providers: [
        { provide: IpaDictionaryStore, useValue: store },
        provideRouter([]),
      ],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('calls clearSymbol and loadCheckSummary on init', () => {
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    expect(store.clearSymbol).toHaveBeenCalled();
    expect(store.loadCheckSummary).toHaveBeenCalled();
  });

  it('shows loading state when status is loading', () => {
    store.checkSummary.set({ status: 'loading', items: [] });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock).toBeTruthy();
    expect(stateBlock.getAttribute('status')).toBe('loading');
  });

  it('shows error state when status is error', () => {
    store.checkSummary.set({ status: 'error', items: [], error: 'Network error' });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock).toBeTruthy();
    expect(stateBlock.getAttribute('status')).toBe('error');
  });

  it('shows empty state when no rows', () => {
    store.checkSummary.set({ status: 'success', items: [] });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const stateBlock = fixture.nativeElement.querySelector('app-ipa-state-block');
    expect(stateBlock).toBeTruthy();
    expect(stateBlock.getAttribute('status')).toBe('empty');
  });

  it('renders metrics when data is available', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const metrics = fixture.nativeElement.querySelector('.ipa-metrics');
    expect(metrics).toBeTruthy();

    const metricValues = metrics!.querySelectorAll('.ipa-metric__value');
    expect(metricValues.length).toBe(5);
  });

  it('displays correct totals from rows', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const totals = component.totals();

    expect(totals.total).toBe(350); // 100 + 200 + 50
    expect(totals.exact).toBe(270); // 80 + 150 + 40
    expect(totals.composite).toBe(35); // 10 + 20 + 5
    expect(totals.orphan).toBe(45); // 10 + 30 + 5
    expect(totals.wellFormedPct).toBe(87.1); // Math.round(((270+35)/350)*1000)/10
  });

  it('sorts rows by wellFormedPct ascending', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const rows = component.rows();

    expect(rows[0].langBcp47).toBe('zh'); // 85%
    expect(rows[1].langBcp47).toBe('en'); // 90%
    expect(rows[2].langBcp47).toBe('ja'); // 90%
  });

  it('selects and deselects a row', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(mockRows[0]);

    expect(component.selected()).toBe(mockRows[0]);
    expect(component.isSelected(mockRows[0])).toBe(true);
    expect(component.isSelected(mockRows[1])).toBe(false);

    component.selectRow(null);
    expect(component.selected()).toBeNull();
  });

  it('highlights the selected row', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(mockRows[0]);
    fixture.detectChanges();

    // Rows are sorted by wellFormedPct, so mockRows[0] (en, 90%) is not first
    // zh (85%) is first, then en (90%), then ja (90%)
    const rows = fixture.nativeElement.querySelectorAll('.ipa-table__row.is-selected');
    expect(rows.length).toBe(1);
  });

  it('shows detail panel when a row is selected', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(mockRows[0]);
    fixture.detectChanges();

    const detailPanel = fixture.nativeElement.querySelector('app-ipa-detail-panel');
    expect(detailPanel).toBeTruthy();
  });

  it('hides detail panel when no row is selected', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const detailPanel = fixture.nativeElement.querySelector('app-ipa-detail-panel');
    expect(detailPanel).toBeNull();
  });

  it('rounds percentages correctly', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.round(85.555)).toBe(85.6);
    expect(component.round(90)).toBe(90);
    expect(component.round(0)).toBe(0);
  });

  it('reloads check summary on retry', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.reload();

    expect(store.loadCheckSummary).toHaveBeenCalledWith(true);
  });

  it('renders table with language links', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const tableLinks = fixture.nativeElement.querySelectorAll('.ipa-table__link');
    expect(tableLinks.length).toBeGreaterThan(0);
  });

  it('renders progress bars for each row', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const progressBars = fixture.nativeElement.querySelectorAll('.ipa-progress__bar');
    expect(progressBars.length).toBe(3); // one per row
  });

  it('has correct aria attributes on progress bar', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const progressBar = fixture.nativeElement.querySelector('.ipa-progress[role="progressbar"]');
    expect(progressBar).toBeTruthy();
    expect(progressBar.getAttribute('aria-valuemin')).toBe('0');
    expect(progressBar.getAttribute('aria-valuemax')).toBe('100');
  });

  it('renders detail list with correct values for selected row', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(mockRows[0]);
    fixture.detectChanges();

    const detailList = fixture.nativeElement.querySelector('.ipa-detail-list');
    expect(detailList).toBeTruthy();

    const dts = detailList!.querySelectorAll('dt');
    const dds = detailList!.querySelectorAll('dd');
    expect(dts.length).toBe(5);
    expect(dds.length).toBe(5);
  });

  it('renders detail actions with links when langBcp47 is present', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.selectRow(mockRows[0]);
    fixture.detectChanges();

    const actions = fixture.nativeElement.querySelector('.ipa-detail-actions');
    expect(actions).toBeTruthy();

    const buttons = actions!.querySelectorAll('a[mat-stroked-button], a[mat-button]');
    expect(buttons.length).toBe(2);
  });

  it('shows "—" for rows without langBcp47', () => {
    const rowsWithoutLang: IpaOrthographyReportRow[] = [
      { langBcp47: '', total: 10, exact: 8, composite: 1, orphan: 1, wellFormedPct: 90 },
    ];
    store.checkSummary.set({ status: 'success', items: rowsWithoutLang });

    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const tableCells = fixture.nativeElement.querySelectorAll('td');
    // The first cell should contain "—" for empty langBcp47
    const firstCellText = tableCells[0]?.textContent;
    expect(firstCellText).toContain('—');
  });

  it('renders inline orphan link when langBcp47 is present', () => {
    store.checkSummary.set({ status: 'success', items: mockRows });
    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const inlineLinks = fixture.nativeElement.querySelectorAll('.ipa-table__link--inline');
    expect(inlineLinks.length).toBe(3); // all rows have langBcp47
  });

  it('computes totals correctly when rows are empty', () => {
    store.checkSummary.set({ status: 'success', items: [] });

    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const totals = component.totals();

    expect(totals.total).toBe(0);
    expect(totals.exact).toBe(0);
    expect(totals.wellFormedPct).toBe(0);
  });

  it('computes totals correctly when total is zero', () => {
    const zeroRows: IpaOrthographyReportRow[] = [
      { langBcp47: 'xx', total: 0, exact: 0, composite: 0, orphan: 0, wellFormedPct: 0 },
    ];
    store.checkSummary.set({ status: 'success', items: zeroRows });

    const fixture = TestBed.createComponent(IpaCheckSummaryComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const totals = component.totals();

    expect(totals.total).toBe(0);
    expect(totals.wellFormedPct).toBe(0);
  });
});
