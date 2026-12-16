import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

import { searchIpaTerms } from '../../lib';

/** Данные диалога глоссария. */
export type IpaGlossaryData = {
  /** Термин, который нужно подсветить/раскрыть. */
  readonly termId?: string;
};

/**
 * Шторка-глоссарий с поиском по терминам и бытовым синонимам.
 */
@Component({
  selector: 'app-ipa-glossary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>Глоссарий IPA</h2>
    <mat-dialog-content>
      <label class="ipa-glossary__search">
        <mat-icon aria-hidden="true">search</mat-icon>
        <input
          type="search"
          placeholder="Например: звук th, мягкое ш, верхний гласный"
          aria-label="Поиск по глоссарию"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
        />
      </label>

      @if (results().length) {
        <dl class="ipa-glossary__list">
          @for (term of results(); track term.id) {
            <div
              class="ipa-glossary__item"
              [class.ipa-glossary__item--active]="term.id === activeId()"
            >
              <dt>
                {{ term.term }} <span>— {{ term.simple }}</span>
              </dt>
              <dd>
                {{ term.definition }} <em>{{ term.example }}</em>
              </dd>
            </div>
          }
        </dl>
      } @else {
        <p class="ipa-glossary__empty">Термин не найден. Попробуйте описать звук словами.</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close type="button">Закрыть</button>
    </mat-dialog-actions>
  `,
  styles: `
    .ipa-glossary__search {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.25rem 0.75rem;
      border: 1px solid var(--mat-sys-outline, #79747e);
      border-radius: 999px;
      margin-bottom: 1rem;
    }

    .ipa-glossary__search input {
      flex: 1;
      min-height: 2.25rem;
      border: 0;
      outline: 0;
      background: transparent;
      color: inherit;
      font: inherit;
    }

    .ipa-glossary__list {
      margin: 0;
      display: grid;
      gap: 0.75rem;
    }

    .ipa-glossary__item {
      padding: 0.5rem 0.75rem;
      border-radius: 0.5rem;
    }

    .ipa-glossary__item--active {
      background: var(--mat-sys-secondary-container, #e8def8);
    }

    .ipa-glossary__item dt {
      font-weight: 600;
    }

    .ipa-glossary__item dt span {
      font-weight: 400;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-glossary__item dd {
      margin: 0.25rem 0 0;
      font-size: 0.875rem;
    }

    .ipa-glossary__item dd em {
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-glossary__empty {
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaGlossaryComponent {
  private readonly data = inject<IpaGlossaryData | null>(MAT_DIALOG_DATA, { optional: true });

  /** Поисковый запрос. */
  readonly query = signal('');

  /** Активный термин (подсветка). */
  readonly activeId = signal(this.data?.termId ?? '');

  /** Результаты поиска. */
  readonly results = computed(() => searchIpaTerms(this.query()));
}
