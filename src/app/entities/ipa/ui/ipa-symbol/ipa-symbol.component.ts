import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Кнопка IPA-символа в ячейке таблицы или карточке.
 *
 * @remarks
 * Доступна с клавиатуры (`button`), состояние выбора передаётся через
 * `aria-pressed`. Клик открывает панель символа.
 */
@Component({
  selector: 'app-ipa-symbol',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="ipa-symbol"
      [class.ipa-symbol--selected]="selected()"
      [attr.aria-pressed]="selected()"
      [attr.aria-label]="label() || symbol()"
      (click)="pressed.emit(symbol())"
    >
      {{ symbol() }}
    </button>
  `,
  styles: `
    .ipa-symbol {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 2.5rem;
      min-height: 2.5rem;
      padding: 0.15rem 0.35rem;
      border: 1px solid transparent;
      border-radius: 0.375rem;
      background: transparent;
      color: inherit;
      cursor: pointer;
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.25rem;
      line-height: 1.2;
    }

    .ipa-symbol:hover {
      border-color: var(--mat-sys-outline, #79747e);
    }

    .ipa-symbol:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #6750a4);
      outline-offset: 2px;
    }

    .ipa-symbol--selected {
      border-color: var(--mat-sys-primary, #6750a4);
      background: var(--mat-sys-primary-container, #eaddff);
      color: var(--mat-sys-on-primary-container, #21005d);
    }
  `,
})
export class IpaSymbolComponent {
  /** Отображаемый символ. */
  readonly symbol = input.required<string>();

  /** Выбран ли символ. */
  readonly selected = input(false);

  /** Необязательная доступная подпись. */
  readonly label = input('');

  /** Клик по символу. */
  readonly pressed = output<string>();
}
