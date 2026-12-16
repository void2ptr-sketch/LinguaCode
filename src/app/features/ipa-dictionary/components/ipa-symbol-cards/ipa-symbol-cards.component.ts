import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { IpaSymbolComponent } from '../../../../entities/ipa';

/** Карточка символа для мобильного режима и списочных ресурсов. */
export type IpaSymbolCard = {
  readonly symbol: string;
  readonly meta: string;
  readonly notes?: string;
};

/**
 * Сетка карточек IPA-символов.
 *
 * @remarks
 * Используется как мобильная замена pivot-таблиц и как основной вид
 * списочных ресурсов (прочие знаки, супрасегменталы, каталог).
 */
@Component({
  selector: 'app-ipa-symbol-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaSymbolComponent],
  template: `
    @if (items().length) {
      <ul class="ipa-symbol-cards">
        @for (item of items(); track item.symbol + item.meta) {
          <li class="ipa-symbol-cards__card">
            <app-ipa-symbol
              [symbol]="item.symbol"
              [selected]="item.symbol === selected()"
              [label]="item.symbol + ' — ' + item.meta"
              (pressed)="symbolSelected.emit($event)"
            />
            <p class="ipa-symbol-cards__meta">{{ item.meta }}</p>
            @if (item.notes) {
              <p class="ipa-symbol-cards__notes">{{ item.notes }}</p>
            }
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .ipa-symbol-cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .ipa-symbol-cards__card {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.25rem;
      padding: 0.5rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.5rem;
      background: var(--mat-sys-surface, #fff);
    }

    .ipa-symbol-cards__meta {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-symbol-cards__notes {
      margin: 0;
      font-size: 0.75rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  `,
})
export class IpaSymbolCardsComponent {
  /** Карточки для отображения. */
  readonly items = input<readonly IpaSymbolCard[]>([]);

  /** Выбранный символ. */
  readonly selected = input<string | null>(null);

  /** Выбор символа. */
  readonly symbolSelected = output<string>();
}
