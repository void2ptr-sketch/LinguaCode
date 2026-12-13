import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import type {
  HanziLexemeDto,
  HanziLevelDto,
  HanziReadingDto,
} from '../../../../entities/chinese/model';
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

/** Строка таблицы: чтение и/или бейдж метаданных (уровень, частота). */
type HeaderReadingRow = {
  label: string;
  value: string;
  primary?: boolean;
  pinyin?: boolean;
  meta?: string;
};

/** Шапка статьи: глиф/слово, таблица чтений, уровни и кнопка аудио. */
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
          <span class="article-header__meta">
            @if (row.meta) {
              <span class="article-header__badge">{{ row.meta }}</span>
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
      grid-template-columns: auto auto minmax(0, 1fr);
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

    .article-header__meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      font-size: 0.75rem;
    }

    .article-header__badge {
      padding: 0.125rem 0.5rem;
      border-radius: 999px;
      background: var(--mat-sys-surface-container, #ececec);
    }

    button {
      grid-area: audio;
    }
  `,
})
export class ArticleHeaderComponent {
  readonly subject = input.required<DictionarySubject>();
  readonly levels = input<readonly HanziLevelDto[]>([]);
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

  readonly frequencyRank = computed(() => {
    const subject = this.subject();
    return subject.kind === 'glyph' ? subject.entry.frequencyRank : subject.lexeme.frequencyRank;
  });

  /** Бейджи метаданных: уровни в исходном порядке, затем частота. */
  readonly metaItems = computed((): string[] => {
    const items = this.levels().map((level) => `${level.system} ${level.level}`.trim());
    const rank = this.frequencyRank();
    if (rank !== undefined && rank !== null) {
      items.push(`Частота #${rank}`);
    }
    return items;
  });

  /** Строки таблицы: чтение в левой колонке, бейдж метаданных — в правой. */
  readonly readingRows = computed((): HeaderReadingRow[] => {
    const subject = this.subject();
    const readings =
      subject.kind === 'lexeme'
        ? this.lexemeReadingRows(subject.lexeme)
        : this.readings().map(
            (reading): HeaderReadingRow => ({
              label: readingLabel(reading.scheme),
              value: reading.value ?? '',
              primary: reading.primary,
              pinyin: reading.scheme?.toLowerCase() === 'pinyin',
            }),
          );

    const meta = this.metaItems();
    const length = Math.max(readings.length, meta.length);
    return Array.from({ length }, (_, index) => ({
      ...(readings[index] ?? { label: '', value: '' }),
      ...(meta[index] ? { meta: meta[index] } : {}),
    }));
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
