import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import {
  IpaStateBlockComponent,
  IpaSymbolComponent,
  type IpaAsyncState,
  type IpaSegmentRow,
} from '../../../../entities/ipa';

/**
 * Результат сегментации IPA-строки.
 *
 * @remarks
 * Показывает сводку «Сегментов: N · вне инвентаря: M», таблицу сегментов и
 * текстовое объяснение проблемных символов. `seq` выводится как есть.
 */
@Component({
  selector: 'app-ipa-segment-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, IpaStateBlockComponent, IpaSymbolComponent],
  template: `
    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" [showReset]="false" />
    } @else if (state().status === 'loading') {
      <app-ipa-state-block status="loading" />
    } @else if (!state().items.length) {
      @if (inputValue()) {
        <app-ipa-state-block
          status="empty"
          emptyText="Не удалось разбить строку на сегменты."
          [showReset]="false"
        />
      } @else {
        <p class="ipa-segment-result__idle">
          Введите IPA-строку выше, чтобы увидеть её разбивку на сегменты.
        </p>
      }
    } @else {
      <p class="ipa-segment-result__summary" aria-live="polite">
        Сегментов: <strong>{{ state().items.length }}</strong> · вне инвентаря:
        <strong>{{ outsideCount() }}</strong>
      </p>

      <table class="ipa-table">
        <caption>
          Сегменты IPA-строки
        </caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Символ</th>
            <th scope="col">Статус</th>
          </tr>
        </thead>
        <tbody>
          @for (row of state().items; track row.seq) {
            <tr>
              <td>{{ row.seq }}</td>
              <td>
                <app-ipa-symbol [symbol]="row.symbol" (pressed)="symbolSelected.emit($event)" />
              </td>
              <td>
                @if (row.inInventory) {
                  <span class="ipa-segment-result__ok">в инвентаре</span>
                } @else {
                  <span class="ipa-segment-result__problem">
                    <mat-icon inline aria-hidden="true">warning</mat-icon>
                    нет в инвентаре
                  </span>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>

      @if (outsideCount()) {
        <p class="ipa-segment-result__problem-text">
          Символы вне инвентаря: {{ outsideSymbols() }}. Их нет в эталонной орфографии — проверьте
          запись или добавьте символ в инвентарь.
        </p>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .ipa-segment-result__idle,
    .ipa-segment-result__summary {
      margin: 0;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-segment-result__ok {
      color: var(--mat-sys-primary, #6750a4);
    }

    .ipa-segment-result__problem {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      color: var(--mat-sys-error, #b3261e);
    }

    .ipa-segment-result__problem-text {
      margin: 0;
      font-size: 0.875rem;
      color: var(--mat-sys-error, #b3261e);
    }
  `,
})
export class IpaSegmentResultComponent {
  /** Состояние сегментации из store. */
  readonly state = input.required<IpaAsyncState<IpaSegmentRow>>();

  /** Последняя введённая строка. */
  readonly inputValue = input('');

  /** Выбор символа в панель. */
  readonly symbolSelected = output<string>();

  /** Сколько сегментов вне инвентаря. */
  readonly outsideCount = computed(
    () => this.state().items.filter((row) => !row.inInventory).length,
  );

  /** Перечень символов вне инвентаря. */
  readonly outsideSymbols = computed(() =>
    this.state()
      .items.filter((row) => !row.inInventory)
      .map((row) => row.symbol)
      .join(', '),
  );
}
