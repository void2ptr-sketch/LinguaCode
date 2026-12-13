import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { HanziLicenseSource } from '../../../../entities/chinese/model';

/** Раскрываемая атрибуция источников и лицензий статьи. */
@Component({
  selector: 'app-dictionary-license-attribution',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="license">
      <summary class="license__summary">Источники и лицензии ({{ sources().length }})</summary>
      <ul class="license__list">
        @for (source of sources(); track source.source + source.license) {
          <li class="license__item">
            <span class="license__source">{{ source.source }}</span>
            <span class="license__license">{{ source.license }}</span>
          </li>
        }
      </ul>
    </details>
  `,
  styles: `
    .license {
      padding: 0.75rem 1rem;
      border-radius: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
      font-size: 0.875rem;
    }

    .license__summary {
      cursor: pointer;
      font-weight: 600;
    }

    .license__list {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      margin: 0.75rem 0 0;
      padding: 0;
      list-style: none;
    }

    .license__item {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
    }

    .license__license {
      opacity: 0.75;
      text-align: right;
    }
  `,
})
export class LicenseAttributionComponent {
  readonly sources = input<readonly HanziLicenseSource[]>([]);
}
