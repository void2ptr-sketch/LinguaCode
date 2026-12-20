import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ArticleCardsComponent } from './article-cards.component';
import type { HanziAudioDto } from '../../../../entities/chinese/model';
import type { DictionaryCard } from '../../types/dictionary-article.types';

const meaningCard: DictionaryCard = {
  kind: 'meanings',
  senses: [
    { id: 's1', partOfSpeech: 'noun', definitionRu: 'сущее', definitionEn: 'entity' },
    { id: 's2', definitionZh: '存在' },
  ],
};

const frequencyCard: DictionaryCard = {
  kind: 'frequency',
  rank: 42,
};

const examplesCard: DictionaryCard = {
  kind: 'examples',
  examples: [
    { order: 1, textZh: '你好', pinyin: 'nǐ hǎo', translationRu: 'привет' },
  ],
};

const compositionCard: DictionaryCard = {
  kind: 'composition',
  components: [
    { glyph: '人', role: 'компонент' },
    { glyph: '一口' },
  ],
};

const glyphCard: DictionaryCard = {
  kind: 'glyph',
  entry: {
    glyph: '你',
    strokeCount: 7,
    unicodeCodepoint: 20320,
    gb18030Code: 50160,
    etymology: '会意',
  },
};

const variantsCard: DictionaryCard = {
  kind: 'variants',
  variants: [
    { glyph: '妳', relation: 'женский род' },
  ],
};

const relationsCard: DictionaryCard = {
  kind: 'relations',
  relations: [
    { glyph: '妳', relationType: 'вариант', system: 'Kangxi', version: '1.0' },
  ],
};

const levelsCard: DictionaryCard = {
  kind: 'levels',
  levels: [
    { system: 'HSK', level: '1', name: 'Начальный' },
  ],
};

const audioCard: DictionaryCard = {
  kind: 'audio',
  audio: [
    { readingKey: 'nǐ', url: '/audio/ni.mp3', checksum: 'abc' },
  ],
};

const licenseCard: DictionaryCard = {
  kind: 'license',
  sources: [{ source: 'Pleco', license: 'CC-BY-SA' }],
};

const historyCard: DictionaryCard = {
  kind: 'history',
  visitedAt: '2025-01-15T10:00:00Z',
};

describe('ArticleCardsComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ArticleCardsComponent],
      providers: [provideRouter([])],
    });
  });

  it('creates', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders empty when cards array is empty', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', []);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.card');
    expect(cards.length).toBe(0);
  });

  it('renders meanings card with part of speech', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [meaningCard]);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('.card');
    expect(section.querySelector('.card__title')?.textContent).toBe('Значения');
    expect(section.querySelector('.card__pos')?.textContent).toBe('noun');
    expect(section.querySelector('.card__meaning')?.textContent).toContain('сущее');
  });

  it('renders meanings card without part of speech', () => {
    const card: DictionaryCard = {
      kind: 'meanings',
      senses: [{ id: 's1', definitionZh: '存在' }],
    };
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [card]);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('.card');
    const pos = section.querySelector('.card__pos');
    expect(pos).toBeNull();
    expect(section.textContent).toContain('存在');
  });

  it('renders frequency card', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [frequencyCard]);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('.card--frequency');
    expect(section.querySelector('.card__frequency')?.textContent).toBe('Частота #42');
  });

  it('renders examples card with all fields', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [examplesCard]);
    fixture.detectChanges();

    const example = fixture.nativeElement.querySelector('.card__example');
    expect(example.querySelector('.card__example-zh')?.textContent).toBe('你好');
    expect(example.querySelector('.card__example-pinyin')?.textContent).toBe('nǐ hǎo');
    expect(example.querySelector('.card__example-ru')?.textContent).toBe('привет');
  });

  it('renders composition card with clickable glyph links', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [compositionCard]);
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('.card__chip');
    expect(links.length).toBe(2); // both items have glyph
    expect(links[0].querySelector('.card__chip-glyph')?.textContent).toBe('人');
    expect(links[0].querySelector('.card__chip-role')?.textContent).toBe('компонент');
  });

  it('emits openGlyph when clicking a composition chip', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [compositionCard]);
    fixture.detectChanges();

    const emitted: string[] = [];
    fixture.componentInstance.openGlyph.subscribe((glyph) => emitted.push(glyph));

    const link = fixture.nativeElement.querySelector('.card__chip');
    link.click();

    expect(emitted).toContain('人');
  });

  it('renders glyph card with facts', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [glyphCard]);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('.card--glyph');
    expect(section.querySelector('.card__glyph')?.textContent).toBe('你');
    expect(section.textContent).toContain('Черт');
    expect(section.textContent).toContain('7');
    expect(section.textContent).toContain('U+4F60'); // 20320 in hex
    expect(section.textContent).toContain('GB18030');
    expect(section.textContent).toContain('50160'); // gb18030Code as decimal
    expect(section.textContent).toContain('会意');
  });

  it('renders variants card with clickable links', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [variantsCard]);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.card__chip');
    expect(chip).toBeTruthy();
    expect(chip.querySelector('.card__chip-glyph')?.textContent).toBe('妳');
  });

  it('emits openGlyph when clicking a variant chip', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [variantsCard]);
    fixture.detectChanges();

    const emitted: string[] = [];
    fixture.componentInstance.openGlyph.subscribe((glyph) => emitted.push(glyph));

    const chip = fixture.nativeElement.querySelector('.card__chip');
    chip.click();

    expect(emitted).toContain('妳');
  });

  it('renders relations card with system info', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [relationsCard]);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.card__chip');
    expect(chip.querySelector('.card__chip-system')?.textContent).toBe('Kangxi 1.0');
  });

  it('renders levels card with static chips', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [levelsCard]);
    fixture.detectChanges();

    const chips = fixture.nativeElement.querySelectorAll('.card__chip--static');
    expect(chips.length).toBe(1);
    expect(chips[0].textContent).toContain('HSK 1');
    expect(chips[0].textContent).toContain('Начальный');
  });

  it('renders audio card with play buttons', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [audioCard]);
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button[mat-stroked-button]');
    expect(buttons.length).toBe(1);
    expect(buttons[0].textContent).toContain('nǐ');
  });

  it('emits playAudio when clicking audio button', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [audioCard]);
    fixture.detectChanges();

    const emitted: HanziAudioDto[] = [];
    fixture.componentInstance.playAudio.subscribe((audio) => emitted.push(audio));

    const button = fixture.nativeElement.querySelector('button');
    button.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0].readingKey).toBe('nǐ');
  });

  it('renders license card with attribution component', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [licenseCard]);
    fixture.detectChanges();

    const attribution = fixture.nativeElement.querySelector('app-dictionary-license-attribution');
    expect(attribution).toBeTruthy();
  });

  it('renders history card', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [historyCard]);
    fixture.detectChanges();

    const p = fixture.nativeElement.querySelector('.card__history');
    expect(p?.textContent).toContain('Вы смотрели');
    expect(p?.textContent).toContain('2025-01-15T10:00:00Z');
  });

  it('renders multiple cards', () => {
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [meaningCard, frequencyCard, examplesCard]);
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('section.card, app-dictionary-license-attribution');
    expect(sections.length).toBe(3);
  });

  it('renders examples without pinyin or translation', () => {
    const card: DictionaryCard = {
      kind: 'examples',
      examples: [{ order: 1, textZh: '你好' }],
    };
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [card]);
    fixture.detectChanges();

    const example = fixture.nativeElement.querySelector('.card__example');
    expect(example.querySelector('.card__example-pinyin')).toBeNull();
    expect(example.querySelector('.card__example-ru')).toBeNull();
  });

  it('renders glyph card without optional fields', () => {
    const card: DictionaryCard = {
      kind: 'glyph',
      entry: { glyph: '一' },
    };
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [card]);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('.card--glyph');
    expect(section.querySelector('.card__glyph')?.textContent).toBe('一');
    expect(section.textContent).not.toContain('Черт');
    expect(section.textContent).not.toContain('Unicode');
  });

  it('renders composition without role', () => {
    const card: DictionaryCard = {
      kind: 'composition',
      components: [{ glyph: '亻' }],
    };
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [card]);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.card__chip');
    expect(chip.querySelector('.card__chip-role')).toBeNull();
  });

  it('renders relations without system', () => {
    const card: DictionaryCard = {
      kind: 'relations',
      relations: [{ glyph: '二', relationType: 'родственный' }],
    };
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [card]);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.card__chip');
    expect(chip.querySelector('.card__chip-system')).toBeNull();
  });

  it('renders levels without name', () => {
    const card: DictionaryCard = {
      kind: 'levels',
      levels: [{ system: 'JLPT', level: 'N5' }],
    };
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [card]);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.card__chip--static');
    expect(chip.textContent).toContain('JLPT N5');
    expect(chip.querySelector('.card__chip-role')).toBeNull();
  });

  it('renders audio without readingKey', () => {
    const card: DictionaryCard = {
      kind: 'audio',
      audio: [{ url: '/audio/test.mp3', checksum: 'xyz' }],
    };
    const fixture = TestBed.createComponent(ArticleCardsComponent);
    fixture.componentRef.setInput('cards', [card]);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button');
    expect(button.textContent).toContain('Прослушать');
  });
});
