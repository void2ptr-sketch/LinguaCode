import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Сворачиваемая карточка «Как читать таблицу».
 */
@Component({
  selector: 'app-ipa-help-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <section class="ipa-help-card">
      <button
        type="button"
        class="ipa-help-card__toggle"
        [attr.aria-expanded]="expanded()"
        (click)="expanded.set(!expanded())"
      >
        <mat-icon aria-hidden="true">{{ expanded() ? 'expand_less' : 'expand_more' }}</mat-icon>
        <span>{{ title() }}</span>
      </button>
      @if (expanded()) {
        <div class="ipa-help-card__body">
          <ng-content />
        </div>
      }
    </section>
  `,
  styles: `
    .ipa-help-card {
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.5rem;
      background: var(--mat-sys-surface-container-low, #f7f2fa);
    }

    .ipa-help-card__toggle {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      min-height: 2.75rem;
      padding: 0.5rem 0.75rem;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
    }

    .ipa-help-card__body {
      padding: 0 0.75rem 0.75rem;
      font-size: 0.875rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaHelpCardComponent {
  /** Заголовок карточки. */
  readonly title = input('Как читать таблицу');

  /** Развёрнута ли карточка. */
  readonly expanded = signal(false);
}
