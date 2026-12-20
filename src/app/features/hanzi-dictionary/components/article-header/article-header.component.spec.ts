import { TestBed } from '@angular/core/testing';

import { ArticleHeaderComponent } from './article-header.component';
import type { HanziEntryDto, HanziLexemeDto } from '../../../../entities/chinese/model';
import type { DictionarySubject } from '../../types/dictionary-article.types';

const mockGlyphEntry: HanziEntryDto = {
  glyph: '你',
  readings: [
    { scheme: 'pinyin', value: 'nǐ', primary: true, common: true, tone: 3 },
    { scheme: 'pinyin', value: 'ní', primary: false, common: false, tone: 2 },
    { scheme: 'palladius', value: 'ни', primary: false, common: false, tone: 0 },
  ],
};

const mockLexeme: HanziLexemeDto = {
  text: '你好',
  pinyin: 'nǐ hǎo',
  palladius: 'ни хао',
};

describe('ArticleHeaderComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ArticleHeaderComponent],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders headword for glyph subject', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const headword = fixture.nativeElement.querySelector('.article-header__headword');
    expect(headword?.textContent).toBe('你');
  });

  it('renders headword for lexeme subject', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'lexeme', lexeme: mockLexeme };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const headword = fixture.nativeElement.querySelector('.article-header__headword');
    expect(headword?.textContent).toBe('你好');
  });

  it('renders reading rows for glyph', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    expect(rows.length).toBe(3);
    expect(rows[0].label).toBe('py');
    expect(rows[0].value).toBe('nǐ');
    expect(rows[0].primary).toBe(true);
  });

  it('sorts readings by scheme order', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    // pinyin (0) should come before palladius (2)
    expect(rows[0].label).toBe('py');
  });

  it('marks primary reading', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    expect(rows[0].primary).toBe(true);
  });

  it('marks pinyin for tone coloring', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    expect(rows[0].pinyin).toBe(true);
    expect(rows[2].pinyin).toBe(false); // palladius
  });

  it('renders reading rows for lexeme', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'lexeme', lexeme: mockLexeme };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    expect(rows.length).toBe(2); // pinyin and palladius
    expect(rows[0].label).toBe('py');
    expect(rows[0].primary).toBe(true);
    expect(rows[1].label).toBe('pl');
  });

  it('renders audio button', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button[aria-label="Прослушать"]');
    expect(button).toBeTruthy();
  });

  it('emits playAudio when audio button is clicked', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const emitted: unknown[] = [];
    fixture.componentInstance.playAudio.subscribe(() => emitted.push(true));

    const button = fixture.nativeElement.querySelector('button');
    button.click();

    expect(emitted).toHaveLength(1);
  });

  it('renders no readings for lexeme without pinyin', () => {
    const lexeme: HanziLexemeDto = { text: '测试' };
    const subject: DictionarySubject = { kind: 'lexeme', lexeme };
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    expect(rows.length).toBe(0);
  });

  it('renders no readings for lexeme without palladius', () => {
    const lexeme: HanziLexemeDto = { text: '测试', pinyin: 'cè shì' };
    const subject: DictionarySubject = { kind: 'lexeme', lexeme };
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    expect(rows.length).toBe(1);
    expect(rows[0].label).toBe('py');
  });

  it('renders glyph without readings', () => {
    const entry: HanziEntryDto = { glyph: '一' };
    const subject: DictionarySubject = { kind: 'glyph', entry };
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const rows = fixture.componentInstance.readingRows();
    expect(rows.length).toBe(0);
  });

  it('renders reading labels correctly', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const labels = fixture.componentInstance.readingRows().map((r) => r.label);
    expect(labels).toContain('py');
    expect(labels).toContain('pl');
  });

  it('renders primary value with primary class', () => {
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    const subject: DictionarySubject = { kind: 'glyph', entry: mockGlyphEntry };
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const values = fixture.nativeElement.querySelectorAll('.article-header__value');
    // The first value should have the primary class
    expect(values[0]?.classList.contains('article-header__value--primary')).toBe(true);
  });

  it('handles empty glyph in entry', () => {
    const entry: HanziEntryDto = { glyph: '', readings: [] };
    const subject: DictionarySubject = { kind: 'glyph', entry };
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const headword = fixture.nativeElement.querySelector('.article-header__headword');
    expect(headword?.textContent).toBe('');
  });

  it('handles empty lexeme text', () => {
    const lexeme: HanziLexemeDto = { text: '' };
    const subject: DictionarySubject = { kind: 'lexeme', lexeme };
    const fixture = TestBed.createComponent(ArticleHeaderComponent);
    fixture.componentRef.setInput('subject', subject);
    fixture.detectChanges();

    const headword = fixture.nativeElement.querySelector('.article-header__headword');
    expect(headword?.textContent).toBe('');
  });
});
