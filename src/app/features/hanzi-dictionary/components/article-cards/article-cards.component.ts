import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import type { HanziAudioDto } from '../../../../entities/chinese/model';
import type { DictionaryCard } from '../../types/dictionary-article.types';
import { LicenseAttributionComponent } from '../license-attribution/license-attribution.component';

/** Рендер динамических карточек статьи. */
@Component({
  selector: 'app-dictionary-article-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterLink, LicenseAttributionComponent],
  template: `
    @for (card of cards(); track $index) {
      @switch (card.kind) {
        @case ('meanings') {
          <section class="card">
            <h2 class="card__title">Значения</h2>
            <ol class="card__meanings">
              @for (sense of card.senses; track sense.id ?? $index) {
                <li class="card__meaning">
                  @if (sense.partOfSpeech) {
                    <span class="card__pos">{{ sense.partOfSpeech }}</span>
                  }
                  <span>{{ sense.definitionRu || sense.definitionEn || sense.definitionZh }}</span>
                </li>
              }
            </ol>
          </section>
        }

        @case ('frequency') {
          <section class="card card--frequency">
            <span class="card__frequency">Частота #{{ card.rank }}</span>
          </section>
        }

        @case ('examples') {
          <section class="card">
            <h2 class="card__title">Примеры</h2>
            <ul class="card__examples">
              @for (example of card.examples; track example.order ?? $index) {
                <li class="card__example">
                  <span class="card__example-zh">{{ example.textZh }}</span>
                  @if (example.pinyin) {
                    <span class="card__example-pinyin">{{ example.pinyin }}</span>
                  }
                  @if (example.translationRu) {
                    <span class="card__example-ru">{{ example.translationRu }}</span>
                  }
                </li>
              }
            </ul>
          </section>
        }

        @case ('composition') {
          <section class="card">
            <h2 class="card__title">Состав</h2>
            <div class="card__chips">
              @for (component of card.components; track $index) {
                @if (component.glyph) {
                  <a
                    class="card__chip"
                    [routerLink]="['/dictionary/entry', component.glyph]"
                    (click)="openGlyph.emit(component.glyph!)"
                  >
                    <span class="card__chip-glyph">{{ component.glyph }}</span>
                    @if (component.role) {
                      <span class="card__chip-role">{{ component.role }}</span>
                    }
                  </a>
                }
              }
            </div>
          </section>
        }

        @case ('glyph') {
          <section class="card card--glyph">
            <div class="card__glyph">{{ card.entry.glyph }}</div>
            <dl class="card__facts">
              @if (card.entry.strokeCount !== undefined) {
                <div>
                  <dt>Черт</dt>
                  <dd>{{ card.entry.strokeCount }}</dd>
                </div>
              }
              @if (card.entry.unicodeCodepoint !== undefined) {
                <div>
                  <dt>Unicode</dt>
                  <dd>U+{{ card.entry.unicodeCodepoint.toString(16).toUpperCase() }}</dd>
                </div>
              }
              @if (card.entry.gb18030Code !== undefined) {
                <div>
                  <dt>GB18030</dt>
                  <dd>{{ card.entry.gb18030Code }}</dd>
                </div>
              }
            </dl>
            @if (card.entry.etymology) {
              <p class="card__etymology">{{ card.entry.etymology }}</p>
            }
          </section>
        }

        @case ('variants') {
          <section class="card">
            <h2 class="card__title">Варианты начертания</h2>
            <div class="card__chips">
              @for (variant of card.variants; track $index) {
                @if (variant.glyph) {
                  <a
                    class="card__chip"
                    [routerLink]="['/dictionary/entry', variant.glyph]"
                    (click)="openGlyph.emit(variant.glyph!)"
                  >
                    <span class="card__chip-glyph">{{ variant.glyph }}</span>
                    @if (variant.relation) {
                      <span class="card__chip-role">{{ variant.relation }}</span>
                    }
                  </a>
                }
              }
            </div>
          </section>
        }

        @case ('relations') {
          <section class="card">
            <h2 class="card__title">Связи</h2>
            <div class="card__chips">
              @for (relation of card.relations; track $index) {
                @if (relation.glyph) {
                  <a
                    class="card__chip"
                    [routerLink]="['/dictionary/entry', relation.glyph]"
                    (click)="openGlyph.emit(relation.glyph!)"
                  >
                    <span class="card__chip-glyph">{{ relation.glyph }}</span>
                    <span class="card__chip-role">{{ relation.relationType || 'связь' }}</span>
                    @if (relation.system) {
                      <span class="card__chip-system"
                        >{{ relation.system }} {{ relation.version }}</span
                      >
                    }
                  </a>
                }
              }
            </div>
          </section>
        }

        @case ('levels') {
          <section class="card">
            <h2 class="card__title">Уровни</h2>
            <div class="card__chips">
              @for (level of card.levels; track $index) {
                <span class="card__chip card__chip--static">
                  <span class="card__chip-glyph">{{ level.system }} {{ level.level }}</span>
                  @if (level.name) {
                    <span class="card__chip-role">{{ level.name }}</span>
                  }
                </span>
              }
            </div>
          </section>
        }

        @case ('audio') {
          <section class="card">
            <h2 class="card__title">Аудио</h2>
            <div class="card__audio">
              @for (audio of card.audio; track audio.checksum ?? $index) {
                <button mat-stroked-button type="button" (click)="playAudio.emit(audio)">
                  <mat-icon>volume_up</mat-icon>
                  {{ audio.readingKey || 'Прослушать' }}
                </button>
              }
            </div>
          </section>
        }

        @case ('license') {
          <app-dictionary-license-attribution [sources]="card.sources" />
        }

        @case ('history') {
          <p class="card__history">Вы смотрели: {{ card.visitedAt }}</p>
        }
      }
    }
  `,
  styles: `
    .card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1rem;
      border-radius: 1rem;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
    }

    .card__title {
      margin: 0;
      font-size: 1rem;
    }

    .card__meanings {
      margin: 0;
      padding-left: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .card__pos {
      margin-right: 0.5rem;
      font-size: 0.75rem;
      opacity: 0.7;
      font-style: italic;
    }

    .card__examples {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .card__example {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .card__example-zh {
      font-size: 1.125rem;
    }

    .card__example-pinyin,
    .card__example-ru {
      font-size: 0.875rem;
      opacity: 0.8;
    }

    .card__chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .card__chip {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      min-width: 3rem;
      padding: 0.375rem 0.625rem;
      border-radius: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
      color: inherit;
      text-decoration: none;
    }

    .card__chip:hover,
    .card__chip:focus-visible {
      background: var(--mat-sys-surface-container-high, #f2f2f2);
      outline: none;
    }

    .card__chip--static {
      cursor: default;
    }

    .card__chip-glyph {
      font-size: 1.25rem;
    }

    .card__chip-role,
    .card__chip-system {
      font-size: 0.65rem;
      opacity: 0.7;
    }

    .card--glyph {
      align-items: center;
      text-align: center;
    }

    .card__glyph {
      font-size: 6rem;
      line-height: 1;
    }

    .card__facts {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 1rem;
      margin: 0;
    }

    .card__facts dt {
      font-size: 0.65rem;
      text-transform: uppercase;
      opacity: 0.6;
    }

    .card__facts dd {
      margin: 0;
      font-weight: 600;
    }

    .card__etymology {
      margin: 0;
      max-width: 40rem;
      font-size: 0.875rem;
      opacity: 0.85;
    }

    .card__audio {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .card--frequency {
      padding: 0.5rem 1rem;
    }

    .card__frequency {
      font-size: 0.875rem;
    }

    .card__history {
      margin: 0;
      font-size: 0.75rem;
      opacity: 0.6;
    }
  `,
})
export class ArticleCardsComponent {
  readonly cards = input<readonly DictionaryCard[]>([]);
  readonly openGlyph = output<string>();
  readonly playAudio = output<HanziAudioDto>();
}
