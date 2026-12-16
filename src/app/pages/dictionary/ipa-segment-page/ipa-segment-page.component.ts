import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  IpaSegmentFormComponent,
  IpaSegmentResultComponent,
} from '../../../features/ipa-dictionary';
import { IpaDictionaryStore } from '../../../features/ipa-dictionary';

/**
 * Страница «Каталог · сегментация».
 *
 * @remarks
 * Входная строка хранится в `?ipa=`, при открытии с параметром запрос
 * выполняется автоматически.
 */
@Component({
  selector: 'app-ipa-segment-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaSegmentFormComponent, IpaSegmentResultComponent],
  template: `
    <h1 class="ipa-page-title">Сегментация IPA-строки</h1>
    <app-ipa-segment-form
      [value]="value()"
      (valueChange)="value.set($event)"
      (submitted)="onSubmit($event)"
    />
    <app-ipa-segment-result
      [state]="store.segment()"
      [inputValue]="store.segmentInput()"
      (symbolSelected)="store.selectSymbol($event)"
    />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .ipa-page-title {
      margin: 0 0 0.75rem;
      font-size: 0.875rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaSegmentPageComponent {
  readonly store = inject(IpaDictionaryStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Текущее значение поля ввода. */
  readonly value = signal('');

  constructor() {
    const ipa = this.route.snapshot.queryParamMap.get('ipa')?.trim() ?? '';
    if (ipa) {
      this.value.set(ipa);
      void this.store.runSegment(ipa);
    }
  }

  /** Запускает сегментацию и фиксирует строку в URL. */
  onSubmit(ipa: string): void {
    this.value.set(ipa);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ipa },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    void this.store.runSegment(ipa);
  }
}
