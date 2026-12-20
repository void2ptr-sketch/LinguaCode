import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ResultRowComponent, LexemeRowComponent } from './result-row.component';
import type { HanziLexemeSummaryDto, HanziSearchItemDto } from '../../../../entities/chinese/model';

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

describe('ResultRowComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ResultRowComponent],
      providers: [provideRouter([])],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders glyph', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', mockGlyphItem);
    fixture.detectChanges();

    const glyph = fixture.nativeElement.querySelector('.result-row__glyph');
    expect(glyph?.textContent).toBe('你');
  });

  it('renders reading', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', mockGlyphItem);
    fixture.detectChanges();

    const reading = fixture.nativeElement.querySelector('.result-row__reading');
    expect(reading?.textContent).toBe('nǐ');
  });

  it('renders gloss', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', mockGlyphItem);
    fixture.detectChanges();

    const gloss = fixture.nativeElement.querySelector('.result-row__gloss');
    expect(gloss?.textContent).toBe('ты');
  });

  it('renders level badges', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', mockGlyphItem);
    fixture.detectChanges();

    const badges = fixture.nativeElement.querySelectorAll('.result-row__badge');
    expect(badges.length).toBe(1);
    expect(badges[0].textContent).toBe('HSK 1');
  });

  it('renders frequency rank', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', mockGlyphItem);
    fixture.detectChanges();

    const frequency = fixture.nativeElement.querySelector('.result-row__frequency');
    expect(frequency?.textContent).toBe('#42');
  });

  it('renders chevron icon', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', mockGlyphItem);
    fixture.detectChanges();

    const chevron = fixture.nativeElement.querySelector('.result-row__chevron');
    expect(chevron).toBeTruthy();
  });

  it('emits open with item when clicked', () => {
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', mockGlyphItem);
    fixture.detectChanges();

    const emitted: HanziSearchItemDto[] = [];
    fixture.componentInstance.open.subscribe((item) => emitted.push(item));

    const link = fixture.nativeElement.querySelector('.result-row');
    link.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0].glyph).toBe('你');
  });

  it('renders without levels', () => {
    const item: HanziSearchItemDto = {
      glyph: '一',
      primaryReading: { value: 'yī' },
      gloss: 'один',
    };
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();

    const badges = fixture.nativeElement.querySelectorAll('.result-row__badge');
    expect(badges.length).toBe(0);
  });

  it('renders without frequency rank', () => {
    const item: HanziSearchItemDto = {
      glyph: '二',
      primaryReading: { value: 'èr' },
      gloss: 'два',
    };
    const fixture = TestBed.createComponent(ResultRowComponent);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();

    const frequency = fixture.nativeElement.querySelector('.result-row__frequency');
    expect(frequency).toBeNull();
  });
});

describe('LexemeRowComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LexemeRowComponent],
      providers: [provideRouter([])],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders lexeme text', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', mockLexemeItem);
    fixture.detectChanges();

    const glyph = fixture.nativeElement.querySelector('.result-row__glyph');
    expect(glyph?.textContent).toBe('你好');
  });

  it('renders pinyin', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', mockLexemeItem);
    fixture.detectChanges();

    const reading = fixture.nativeElement.querySelector('.result-row__reading');
    expect(reading?.textContent).toContain('nǐ hǎo');
  });

  it('renders gloss', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', mockLexemeItem);
    fixture.detectChanges();

    const gloss = fixture.nativeElement.querySelector('.result-row__gloss');
    expect(gloss?.textContent).toBe('привет');
  });

  it('renders palladius when present', () => {
    const item: HanziLexemeSummaryDto = {
      ...mockLexemeItem,
      palladius: 'ни хао',
    };
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();

    const palladius = fixture.nativeElement.querySelector('.result-row__palladius');
    expect(palladius?.textContent).toContain('ни хао');
  });

  it('renders level badges', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', mockLexemeItem);
    fixture.detectChanges();

    const badges = fixture.nativeElement.querySelectorAll('.result-row__badge');
    expect(badges.length).toBe(1);
  });

  it('links to dictionary lexeme', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', mockLexemeItem);
    fixture.detectChanges();

    const linkEl = fixture.nativeElement.querySelector('.result-row');
    expect(linkEl.tagName).toBe('A');
  });

  it('emits open with item when clicked', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', mockLexemeItem);
    fixture.detectChanges();

    const emitted: HanziLexemeSummaryDto[] = [];
    fixture.componentInstance.open.subscribe((item) => emitted.push(item));

    const link = fixture.nativeElement.querySelector('.result-row');
    link.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0].text).toBe('你好');
  });

  it('renders without palladius', () => {
    const fixture = TestBed.createComponent(LexemeRowComponent);
    fixture.componentRef.setInput('item', mockLexemeItem);
    fixture.detectChanges();

    const palladius = fixture.nativeElement.querySelector('.result-row__palladius');
    expect(palladius).toBeNull();
  });
});
