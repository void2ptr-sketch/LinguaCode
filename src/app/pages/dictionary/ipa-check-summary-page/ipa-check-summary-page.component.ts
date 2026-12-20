import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaCheckSummaryComponent } from '../../../features/ipa-dictionary';

/** Страница «Инструменты · сводка сверки». */
@Component({
  selector: 'app-ipa-check-summary-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaCheckSummaryComponent],
  template: `
    <h1 class="ipa-page-title">Сводка сверки</h1>
    <app-ipa-check-summary />
  `,
  styles: `
    .ipa-page-title {
      margin: 0 0 0.75rem;
      font-size: 0.875rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaCheckSummaryPageComponent {}
