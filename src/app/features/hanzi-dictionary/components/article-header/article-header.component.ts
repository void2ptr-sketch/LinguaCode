import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import type { HanziLevelDto, HanziReadingDto } from '../../../../entities/chinese/model';
import { ToneColoredTextComponent } from '../../../../entities/chinese/ui';
import type { DictionarySubject } from '../../types/dictionary-article.types';

/** Шапка статьи: глиф/слово, чтения, уровни и кнопка аудио. */
@Component({
  selector: 'app-dictionary-article-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, ToneColoredTextComponent],
  template: `
    <header class="article-header">
      <div class="article-header__headword">{{ headword() }}</div>

      <div
        class="article-header__readings"
        [class.article-header__readings--table]="isLexeme()"
      >
        @for (reading of readings(); track reading.readingKey ?? reading.value) {
          @if (reading.value) {
            <span
              class="article-header__reading"
              [class.article-header__reading--primary]="reading.primary"
            >
              <app-tone-colored-text [text]="reading.value" mode="pinyin" [inline]="true" />
              @if (reading.scheme) {
                <span class="article-header__scheme">{{ reading.scheme }}</span>
              }
            </span>
          }
        }
        @if (lexemePinyin(); as pinyin) {
          <span class="article-header__reading article-header__reading--primary">
            <span class="article-header__scheme">py:</span>
            <app-tone-colored-text [text]="pinyin" mode="pinyin" [inline]="true" />
          </span>
        }
        @if (lexemePalladius(); as palladius) {
          <span class="article-header__reading">
            <span class="article-header__scheme">pl:</span>
            <span>{{ palladius }}</span>
          </span>
        }
      </div>

      <div class="article-header__meta">
        @for (level of levels(); track $index) {
          <span class="article-header__badge">{{ level.system }} {{ level.level }}</span>
        }
        @if (frequencyRank(); as rank) {
          <span class="article-header__badge">Частота #{{ rank }}</span>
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
      grid-template-columns: auto 1fr auto;
      grid-template-areas:
        'headword readings audio'
        'headword meta audio';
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

    .article-header__readings {
      grid-area: readings;
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: baseline;
    }

    .article-header__readings--table {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.125rem 0.5rem;
    }

    .article-header__readings--table .article-header__reading {
      display: contents;
    }

    .article-header__readings--table .article-header__scheme {
      text-align: right;
    }

    .article-header__reading {
      display: inline-flex;
      align-items: baseline;
      gap: 0.25rem;
      opacity: 0.85;
    }

    .article-header__reading--primary {
      font-size: 1.25rem;
      font-weight: 600;
      opacity: 1;
    }

    .article-header__scheme {
      font-size: 0.65rem;
      text-transform: uppercase;
      opacity: 0.6;
    }

    .article-header__meta {
      grid-area: meta;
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

  readonly isLexeme = computed(() => this.subject().kind === 'lexeme');

  readonly headword = computed(() => {
    const subject = this.subject();
    return subject.kind === 'glyph' ? (subject.entry.glyph ?? '') : (subject.lexeme.text ?? '');
  });

  readonly lexemePinyin = computed(() => {
    const subject = this.subject();
    return subject.kind === 'lexeme' ? subject.lexeme.pinyin : undefined;
  });

  readonly lexemePalladius = computed(() => {
    const subject = this.subject();
    return subject.kind === 'lexeme' ? subject.lexeme.palladius : undefined;
  });

  readonly readings = computed((): HanziReadingDto[] => {
    const subject = this.subject();
    if (subject.kind !== 'glyph') {
      return [];
    }
    return [...(subject.entry.readings ?? [])].sort(
      (a, b) =>
        Number(b.primary ?? false) - Number(a.primary ?? false) ||
        Number(b.common ?? false) - Number(a.common ?? false) ||
        (a.tone ?? 0) - (b.tone ?? 0),
    );
  });

  readonly frequencyRank = computed(() => {
    const subject = this.subject();
    return subject.kind === 'glyph' ? subject.entry.frequencyRank : subject.lexeme.frequencyRank;
  });
}
