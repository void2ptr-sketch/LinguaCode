import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import type { HanziLexemeDto, HanziReadingDto } from '../../../../entities/chinese/model';
import { ToneColoredTextComponent } from '../../../../entities/chinese/ui';
import type { DictionarySubject } from '../../types/dictionary-article.types';

/** Короткие метки схем чтения для таблицы в шапке. */
const READING_LABELS: Readonly<Record<string, string>> = {
  pinyin: 'py',
  zhuyin: 'zh',
  palladius: 'pl',
};

/** Порядок отображения схем чтения: py → zh → pl. */
const READING_ORDER: Readonly<Record<string, number>> = {
  pinyin: 0,
  zhuyin: 1,
  palladius: 2,
};

const readingLabel = (scheme: string | undefined): string =>
  (scheme ? READING_LABELS[scheme.toLowerCase()] : undefined) ?? scheme ?? '';

const readingOrder = (scheme: string | undefined): number =>
  (scheme ? READING_ORDER[scheme.toLowerCase()] : undefined) ?? Number.MAX_SAFE_INTEGER;

/** Строка таблицы чтений. */
type HeaderReadingRow = {
  label: string;
  value: string;
  primary?: boolean;
  pinyin?: boolean;
};

/** Шапка статьи: глиф/слово, таблица чтений и кнопка аудио. */
@Component({
  selector: 'app-dictionary-article-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, ToneColoredTextComponent],
  template: `
    <header class="article-header">
      <div class="article-header__headword">{{ headword() }}</div>

      <div class="article-header__details">
        @for (row of readingRows(); track $index) {
          <span class="article-header__label">{{ row.label }}{{ row.label ? ':' : '' }}</span>
          <span
            class="article-header__value"
            [class.article-header__value--primary]="row.primary"
          >
            @if (row.pinyin) {
              <app-tone-colored-text [text]="row.value" mode="pinyin" [inline]="true" />
            } @else {
              {{ row.value }}
            }
          </span>
        }
      </div>

      <button mat-icon-button type="button" aria-label="Прослушать" (click)="playAudio.emit()">
        <mat-icon>volume_up</mat-icon>
      </button>
    </header>
  `,
  styles: `
    .article-header {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      grid-template-areas: 'headword details audio';
      gap: 0.25rem 1rem;
      align-items: center;
      padding: 1rem;
      border-radius: 1rem;
      background: var(--mat-sys-surface-container-low, #fafafa);
    }

    .article-header__headword {
      grid-area: headword;
      font-size: 3.5rem;
      line-height: 1;
      min-width: 4rem;
      text-align: center;
    }

    .article-header__details {
      grid-area: details;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.125rem 0.75rem;
      align-items: baseline;
    }

    .article-header__label {
      font-size: 0.65rem;
      text-transform: uppercase;
      opacity: 0.6;
      text-align: right;
    }

    .article-header__value {
      font-size: 1rem;
      line-height: 1.25;
    }

    .article-header__value--primary {
      font-weight: 600;
    }

    button {
      grid-area: audio;
    }
  `,
})
export class ArticleHeaderComponent {
  readonly subject = input.required<DictionarySubject>();
  readonly playAudio = output<void>();

  readonly headword = computed(() => {
    const subject = this.subject();
    return subject.kind === 'glyph' ? (subject.entry.glyph ?? '') : (subject.lexeme.text ?? '');
  });

  readonly readings = computed((): HanziReadingDto[] => {
    const subject = this.subject();
    if (subject.kind !== 'glyph') {
      return [];
    }
    return [...(subject.entry.readings ?? [])].sort(
      (a, b) =>
        readingOrder(a.scheme) - readingOrder(b.scheme) ||
        Number(b.primary ?? false) - Number(a.primary ?? false) ||
        Number(b.common ?? false) - Number(a.common ?? false) ||
        (a.tone ?? 0) - (b.tone ?? 0),
    );
  });

  /** Строки таблицы чтений. */
  readonly readingRows = computed((): HeaderReadingRow[] => {
    const subject = this.subject();
    return subject.kind === 'lexeme'
      ? this.lexemeReadingRows(subject.lexeme)
      : this.readings().map(
          (reading): HeaderReadingRow => ({
            label: readingLabel(reading.scheme),
            value: reading.value ?? '',
            primary: reading.primary,
            pinyin: reading.scheme?.toLowerCase() === 'pinyin',
          }),
        );
  });

  private lexemeReadingRows(lexeme: HanziLexemeDto): HeaderReadingRow[] {
    const rows: HeaderReadingRow[] = [];
    if (lexeme.pinyin) {
      rows.push({ label: 'py', value: lexeme.pinyin, primary: true, pinyin: true });
    }
    if (lexeme.palladius) {
      rows.push({ label: 'pl', value: lexeme.palladius });
    }
    return rows;
  }
}
