import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { IPA_HELP_CONTROLLER } from '../../model';

/**
 * Инлайн-термин глоссария: пунктирная кнопка, открывающая пояснение.
 */
@Component({
  selector: 'app-ipa-term',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="ipa-term"
      [attr.aria-label]="'Пояснение: ' + label()"
      (click)="openHelp()"
      (focus)="openHelp()"
    >
      {{ label() }}
    </button>
  `,
  styles: `
    .ipa-term {
      padding: 0;
      border: 0;
      border-bottom: 1px dashed currentColor;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: help;
      text-align: inherit;
    }

    .ipa-term:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #6750a4);
      outline-offset: 2px;
    }
  `,
})
export class IpaTermComponent {
  /** Текст термина. */
  readonly label = input.required<string>();

  /** Id термина в реестре глоссария. */
  readonly termId = input.required<string>();

  private readonly help = inject(IPA_HELP_CONTROLLER, { optional: true });

  /** Открывает пояснение термина, если контроллер подключён. */
  openHelp(): void {
    this.help?.open(this.termId());
  }
}
