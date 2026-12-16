import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaPhonemesComponent } from '../../../features/ipa-dictionary';

/** Страница «Каталог · все фонемы». */
@Component({
  selector: 'app-ipa-phonemes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaPhonemesComponent],
  template: `
    <h1 class="ipa-page-title">Все фонемы</h1>
    <app-ipa-phonemes />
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
export class IpaPhonemesPageComponent {}
