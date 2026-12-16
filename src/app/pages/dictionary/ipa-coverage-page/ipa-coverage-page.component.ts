import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaCoverageTableComponent } from '../../../features/ipa-dictionary';

/** Страница «Инструменты · покрытие». */
@Component({
  selector: 'app-ipa-coverage-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaCoverageTableComponent],
  template: `
    <h1 class="ipa-page-title">Покрытие инвентаря</h1>
    <app-ipa-coverage-table />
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
export class IpaCoveragePageComponent {}
