import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SearchResultsComponent } from './search-results.component';
import type { HanziLexemeSummaryDto, HanziSearchItemDto } from '../../../../entities/chinese/model';
import type { DictionarySearchState } from '../../types/dictionary-search.types';

const mockGlyphItem: HanziSearchItemDto = {
  glyph: '你',
  primaryReading: { value: 'nǐ' },
  gloss: 'ты',
  levels: [{ system: 'HSK', level: '1' }],
  frequencyRank: 42,
};

const mockLexemeItem: HanziLexemeSummaryDto = {
  id: 'lex1',
  text: '你好',
  pinyin: 'nǐ hǎo',
  glossLearning: 'привет',
  levels: [{ system: 'HSK', level: '1' }],
};

const createBaseState = (
  overrides: Partial<DictionarySearchState> = {},
): DictionarySearchState => ({
  status: 'idle',
  query: '',
  mode: 'auto',
  glyphs: [],
  lexemes: [],
  totalGlyphs: 0,
  totalLexemes: 0,
  page: 0,
  pageSize: 50,
  lexemePage: 0,
  lexemePageSize: 50,
  error: null,
  datasetNotReady: false,
  ...overrides,
});

describe('SearchResultsComponent', () => {
  let fixture: ComponentFixture<SearchResultsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SearchResultsComponent],
      providers: [provideRouter([])],
    });

    fixture = TestBed.createComponent(SearchResultsComponent);
  });

  it('creates', () => {
    fixture.componentRef.setInput('state', createBaseState({ status: 'idle' }));
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('shows idle state with hint', () => {
    fixture.componentRef.setInput('state', createBaseState({ status: 'idle' }));
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('.results__status');
    expect(status).toBeTruthy();
    expect(status.textContent).toContain('Введите иероглиф');
  });

  it('shows loading state with spinner', () => {
    fixture.componentRef.setInput('state', createBaseState({ status: 'loading' }));
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('.results__status');
    expect(status.textContent).toContain('Ищем в словаре');
    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeTruthy();
  });

  it('shows error state with error message', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({ status: 'error', error: 'Network error' }),
    );
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('.results__status--error');
    expect(status).toBeTruthy();
    expect(status.textContent).toContain('Network error');
  });

  it('shows radical link when dataset not ready', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({ status: 'error', error: 'Dataset not ready', datasetNotReady: true }),
    );
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a[mat-stroked-button]');
    expect(link).toBeTruthy();
    expect(link.getAttribute('routerlink')).toBe('/dictionary/radicals');
  });

  it('shows empty state with palladius hint', () => {
    fixture.componentRef.setInput('state', createBaseState({ status: 'empty', query: 'ни хао' }));
    fixture.componentRef.setInput('palladius', true);
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('.results__status');
    expect(status.textContent).toContain('палладице');
    expect(status.textContent).toContain('ни хао');
  });

  it('shows empty state without palladius hint', () => {
    fixture.componentRef.setInput('state', createBaseState({ status: 'empty', query: 'hello' }));
    fixture.componentRef.setInput('palladius', false);
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('.results__status');
    expect(status.textContent).toContain('hello');
    expect(status.textContent).not.toContain('палладице');
  });

  it('renders glyphs section when available', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        glyphs: [mockGlyphItem],
        totalGlyphs: 1,
      }),
    );
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('.results__section');
    expect(sections.length).toBeGreaterThan(0);

    const title = fixture.nativeElement.querySelector('.results__title');
    expect(title.textContent).toContain('Иероглифы');
  });

  it('renders lexemes section when available', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        lexemes: [mockLexemeItem],
        totalLexemes: 1,
      }),
    );
    fixture.detectChanges();

    const titles = fixture.nativeElement.querySelectorAll('.results__title');
    const lexemeTitle = Array.from(titles).find((t) =>
      (t as HTMLElement).textContent.includes('Слова'),
    );
    expect(lexemeTitle).toBeTruthy();
  });

  it('shows "load more" button when more lexemes available', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        lexemes: [mockLexemeItem],
        totalLexemes: 10,
      }),
    );
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button[mat-stroked-button]');
    expect(button).toBeTruthy();
    expect(button.textContent).toContain('Показать ещё');
  });

  it('hides "load more" button when all lexemes shown', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        lexemes: [mockLexemeItem],
        totalLexemes: 1,
      }),
    );
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button[mat-stroked-button]');
    expect(button).toBeNull();
  });

  it('emits openGlyph when glyph row is clicked', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        glyphs: [mockGlyphItem],
        totalGlyphs: 1,
      }),
    );
    fixture.detectChanges();

    const emitted: HanziSearchItemDto[] = [];
    fixture.componentInstance.openGlyph.subscribe((item) => emitted.push(item));

    const row = fixture.nativeElement.querySelector('app-dictionary-result-row a');
    row.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0].glyph).toBe('你');
  });

  it('emits openLexeme when lexeme row is clicked', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        lexemes: [mockLexemeItem],
        totalLexemes: 1,
      }),
    );
    fixture.detectChanges();

    const emitted: HanziLexemeSummaryDto[] = [];
    fixture.componentInstance.openLexeme.subscribe((item) => emitted.push(item));

    const row = fixture.nativeElement.querySelector('app-dictionary-lexeme-row a');
    row.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0].text).toBe('你好');
  });

  it('emits loadMore when load more button is clicked', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        lexemes: [mockLexemeItem],
        totalLexemes: 10,
      }),
    );
    fixture.detectChanges();

    const emitted: unknown[] = [];
    fixture.componentInstance.loadMore.subscribe(() => emitted.push(true));

    const button = fixture.nativeElement.querySelector('button[mat-stroked-button]');
    button.click();

    expect(emitted).toHaveLength(1);
  });

  it('shows correct glyph count in title', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        glyphs: [mockGlyphItem, { ...mockGlyphItem, glyph: '好' }],
        totalGlyphs: 2,
      }),
    );
    fixture.detectChanges();

    const count = fixture.nativeElement.querySelector('.results__count');
    expect(count?.textContent).toBe('2');
  });

  it('renders result rows for glyphs', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        glyphs: [mockGlyphItem],
        totalGlyphs: 1,
      }),
    );
    fixture.detectChanges();

    const resultRows = fixture.nativeElement.querySelectorAll('app-dictionary-result-row');
    expect(resultRows.length).toBe(1);
  });

  it('renders lexeme rows for lexemes', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'ready',
        lexemes: [mockLexemeItem],
        totalLexemes: 1,
      }),
    );
    fixture.detectChanges();

    const lexemeRows = fixture.nativeElement.querySelectorAll('app-dictionary-lexeme-row');
    expect(lexemeRows.length).toBe(1);
  });

  it('shows idle when no query', () => {
    fixture.componentRef.setInput(
      'state',
      createBaseState({
        status: 'idle',
      }),
    );
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector('.results__status');
    expect(status.textContent).toContain('Введите иероглиф');
  });
});
