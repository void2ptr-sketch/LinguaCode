import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { DictionaryStore } from '../../../features/hanzi-dictionary';

/** Стартовая область статьи: подсказка и локальная история просмотров. */
@Component({
  selector: 'app-dictionary-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterLink],
  template: `
    <div class="dictionary-page">
      <div class="dictionary-page__hint">
        <mat-icon>menu_book</mat-icon>
        <h1>Словарь Hanzi</h1>
        <p>
          Найдите иероглиф по начертанию, пиньиню (<code>ren</code>, <code>rén</code>,
          <code>ren2</code>) или значению. Статья собирается только из доступных данных.
        </p>
      </div>

      @if (store.history().length > 0) {
        <section class="dictionary-page__history">
          <div class="dictionary-page__history-head">
            <h2>Вы смотрели</h2>
            <button mat-button type="button" (click)="store.clearHistory()">Очистить</button>
          </div>
          <div class="dictionary-page__history-list">
            @for (item of store.history(); track item.kind + item.id) {
              <a
                class="dictionary-page__history-item"
                [routerLink]="
                  item.kind === 'glyph'
                    ? ['/dictionary/entry', item.id]
                    : ['/dictionary/lexeme', item.id]
                "
              >
                <span class="dictionary-page__history-title">{{ item.title }}</span>
                @if (item.subtitle) {
                  <span class="dictionary-page__history-subtitle">{{ item.subtitle }}</span>
                }
              </a>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .dictionary-page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      padding: 1rem;
    }

    .dictionary-page__hint {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      padding: 2rem 1rem;
      text-align: center;
      opacity: 0.9;
    }

    .dictionary-page__hint h1 {
      margin: 0;
      font-size: 1.5rem;
    }

    .dictionary-page__hint p {
      margin: 0;
      max-width: 34rem;
    }

    .dictionary-page__history {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .dictionary-page__history-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .dictionary-page__history-head h2 {
      margin: 0;
      font-size: 1rem;
    }

    .dictionary-page__history-list {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .dictionary-page__history-item {
      display: flex;
      gap: 0.75rem;
      align-items: baseline;
      padding: 0.5rem 0.75rem;
      border-radius: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
      color: inherit;
      text-decoration: none;
    }

    .dictionary-page__history-title {
      font-size: 1.125rem;
    }

    .dictionary-page__history-subtitle {
      opacity: 0.7;
    }
  `,
})
export class DictionaryPageComponent {
  readonly store = inject(DictionaryStore);
}
