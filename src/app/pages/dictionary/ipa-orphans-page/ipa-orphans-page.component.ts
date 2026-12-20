import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaOrphanListComponent } from '../../../features/ipa-dictionary';

/** Страница «Инструменты · символы вне инвентаря». */
@Component({
  selector: 'app-ipa-orphans-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaOrphanListComponent],
  template: `
    <h1 class="ipa-page-title">Символы вне инвентаря</h1>
    <app-ipa-orphan-list />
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
export class IpaOrphansPageComponent {}
