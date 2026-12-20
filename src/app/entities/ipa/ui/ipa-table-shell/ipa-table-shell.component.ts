import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Обёртка широких IPA-таблиц: горизонтальный скролл и доступная область.
 */
@Component({
  selector: 'app-ipa-table-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ipa-table-shell" role="region" tabindex="0" [attr.aria-label]="caption()">
      <ng-content />
    </div>
  `,
  styles: `
    .ipa-table-shell {
      overflow-x: auto;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.5rem;
      background: var(--mat-sys-surface, #fff);
    }

    .ipa-table-shell:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #6750a4);
      outline-offset: 2px;
    }
  `,
})
export class IpaTableShellComponent {
  /** Доступное имя области прокрутки. */
  readonly caption = input('Таблица IPA');
}
