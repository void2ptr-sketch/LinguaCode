import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';

import type { HanziLexemeSummaryDto, HanziSearchItemDto } from '../../../../entities/chinese/model';
import type { DictionarySearchState } from '../../types/dictionary-search.types';
import { LexemeRowComponent, ResultRowComponent } from '../result-row/result-row.component';

/** Список результатов поиска со всеми состояниями (loading/empty/error). */
@Component({
  selector: 'app-dictionary-search-results',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    RouterLink,
    ResultRowComponent,
    LexemeRowComponent,
  ],
  template: `
    @if (state().status === 'loading') {
      <div class="results__status">
        <mat-spinner diameter="32" />
        <span>Ищем в словаре…</span>
      </div>
    } @else if (state().status === 'error') {
      <div class="results__status results__status--error">
        <mat-icon>error_outline</mat-icon>
        <span>{{ state().error }}</span>
        @if (state().datasetNotReady) {
          <a mat-stroked-button routerLink="/dictionary/radicals">Открыть радикалы</a>
        }
      </div>
    } @else if (state().status === 'empty' && state().query) {
      <div class="results__status">
        <mat-icon>search_off</mat-icon>
        @if (cyrillic()) {
          <span>Поиск по кириллице не поддерживается.</span>
          <span class="results__hint">
            Введите иероглиф или пиньинь — например, <code>人</code>, <code>ren</code>,
            <code>rén</code> или <code>ren2</code>.
          </span>
        } @else {
          <span>Ничего не найдено для «{{ state().query }}».</span>
          <span class="results__hint">
            Проверьте пиньинь (например, <code>ren</code> / <code>rén</code> / <code>ren2</code>),
            попробуйте один иероглиф или откройте каталог радикалов.
          </span>
        }
        <a mat-stroked-button routerLink="/dictionary/radicals">Каталог радикалов</a>
      </div>
    } @else if (state().status === 'idle') {
      <div class="results__status">
        <mat-icon>menu_book</mat-icon>
        <span>Введите иероглиф, пиньинь или значение.</span>
      </div>
    } @else {
      @if (state().glyphs.length > 0) {
        <section class="results__section">
          <h2 class="results__title">
            Иероглифы
            <span class="results__count">{{ state().totalGlyphs }}</span>
          </h2>
          <div class="results__list">
            @for (item of state().glyphs; track item.glyph) {
              <app-dictionary-result-row [item]="item" (open)="openGlyph.emit($event)" />
            }
          </div>
        </section>
      }

      @if (state().lexemes.length > 0) {
        <section class="results__section">
          <h2 class="results__title">
            Слова и фразы
            <span class="results__count">{{ state().totalLexemes }}</span>
          </h2>
          <div class="results__list">
            @for (item of state().lexemes; track item.text ?? item.id) {
              <app-dictionary-lexeme-row [item]="item" (open)="openLexeme.emit($event)" />
            }
          </div>
          @if (state().lexemes.length < state().totalLexemes) {
            <button mat-stroked-button type="button" (click)="loadMore.emit()">
              Показать ещё ({{ state().lexemes.length }} из {{ state().totalLexemes }})
            </button>
          }
        </section>
      }
    }
  `,
  styles: `
    .results__status {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 2.5rem 1rem;
      text-align: center;
      opacity: 0.9;
    }

    .results__status--error {
      color: var(--mat-sys-error, #b3261e);
    }

    .results__hint {
      max-width: 34rem;
      font-size: 0.875rem;
      opacity: 0.8;
    }

    .results__section {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-bottom: 1.5rem;
    }

    .results__title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      font-size: 1rem;
    }

    .results__count {
      font-size: 0.75rem;
      padding: 0 0.5rem;
      border-radius: 999px;
      background: var(--mat-sys-surface-container, #ececec);
      opacity: 0.8;
    }

    .results__list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
  `,
})
export class SearchResultsComponent {
  readonly state = input.required<DictionarySearchState>();
  readonly cyrillic = input(false);
  readonly openGlyph = output<HanziSearchItemDto>();
  readonly openLexeme = output<HanziLexemeSummaryDto>();
  readonly loadMore = output<void>();
}
