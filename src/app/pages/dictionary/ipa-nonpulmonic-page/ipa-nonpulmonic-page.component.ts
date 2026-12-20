import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaNonpulmonicComponent } from '../../../features/ipa-dictionary';

/** Страница «Согласные · непульмонические». */
@Component({
  selector: 'app-ipa-nonpulmonic-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaNonpulmonicComponent],
  template: `
    <h1 class="ipa-page-title">Непульмонические согласные</h1>
    <app-ipa-nonpulmonic />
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
export class IpaNonpulmonicPageComponent {}
