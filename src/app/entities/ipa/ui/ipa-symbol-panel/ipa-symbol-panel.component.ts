import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import type { IpaDisplayMode, IpaSymbolDetails } from '../../model';

/**
 * Правая панель (desktop) / нижняя шторка (mobile) с деталями символа.
 *
 * @remarks
 * Данные берутся из уже загруженного списка ресурса — отдельного endpoint
 * символа в API нет. Копирование кладёт в буфер «голый» символ без скобок.
 */
@Component({
  selector: 'app-ipa-symbol-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (details(); as current) {
      <aside class="ipa-symbol-panel" role="dialog" aria-modal="false" aria-label="Детали символа">
        <header class="ipa-symbol-panel__header">
          <div>
            <p class="ipa-symbol-panel__eyebrow">СИМВОЛ</p>
            <p class="ipa-symbol-panel__symbol">{{ current.symbol }}</p>
          </div>
          <button mat-icon-button type="button" aria-label="Закрыть панель" (click)="closed.emit()">
            <mat-icon>close</mat-icon>
          </button>
        </header>

        <p class="ipa-symbol-panel__transcription">[{{ current.symbol }}]</p>

        @if (mode() === 'simple') {
          <p class="ipa-symbol-panel__simple">
            <strong>Простыми словами:</strong>
            {{ simpleDescription(current) }}
          </p>
        } @else {
          <dl class="ipa-symbol-panel__details">
            <dt>Номер IPA</dt>
            <dd>{{ current.ipaNumber ?? '—' }}</dd>
            <dt>X-SAMPA</dt>
            <dd>{{ current.xsampa || '—' }}</dd>
            <dt>Тип</dt>
            <dd>{{ current.phonemeType || '—' }}</dd>
            <dt>Класс глифа</dt>
            <dd>{{ current.letterClass || '—' }}</dd>
          </dl>
        }

        @if (current.phoneticNotes) {
          <p class="ipa-symbol-panel__notes">{{ current.phoneticNotes }}</p>
        }

        <div class="ipa-symbol-panel__actions">
          <button mat-flat-button type="button" (click)="copy(current.symbol)">
            <mat-icon aria-hidden="true">content_copy</mat-icon>
            Копировать
          </button>
          <span aria-live="polite" class="ipa-symbol-panel__copied">{{ copied() }}</span>
        </div>

        @if (similar().length) {
          <section class="ipa-symbol-panel__similar">
            <p>Похожие символы</p>
            <div class="ipa-symbol-panel__similar-list">
              @for (symbol of similar(); track symbol) {
                <button
                  type="button"
                  class="ipa-symbol-panel__similar-item"
                  (click)="similarSelected.emit(symbol)"
                >
                  {{ symbol }}
                </button>
              }
            </div>
          </section>
        }
      </aside>
    }
  `,
  styles: `
    .ipa-symbol-panel {
      position: sticky;
      top: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      width: 22rem;
      max-width: 100%;
      /* Ширина 22rem — это ширина колонки сетки вместе с padding и border. */
      box-sizing: border-box;
      padding: 1rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.75rem;
      background: var(--mat-sys-surface-container-low, #f7f2fa);
    }

    .ipa-symbol-panel__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .ipa-symbol-panel__eyebrow {
      margin: 0;
      font-size: 0.6875rem;
      letter-spacing: 0.08em;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-symbol-panel__symbol {
      margin: 0;
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 2.5rem;
      line-height: 1.1;
    }

    .ipa-symbol-panel__transcription {
      margin: 0;
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.25rem;
    }

    .ipa-symbol-panel__details {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.25rem 0.75rem;
      margin: 0;
      font-size: 0.875rem;
    }

    .ipa-symbol-panel__details dt {
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-symbol-panel__details dd {
      margin: 0;
    }

    .ipa-symbol-panel__notes {
      margin: 0;
      font-size: 0.875rem;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .ipa-symbol-panel__actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .ipa-symbol-panel__copied {
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-symbol-panel__similar p {
      margin: 0 0 0.25rem;
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-symbol-panel__similar-list {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
    }

    .ipa-symbol-panel__similar-item {
      min-width: 2.25rem;
      min-height: 2.25rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.375rem;
      background: transparent;
      color: inherit;
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.125rem;
      cursor: pointer;
    }

    @media (max-width: 1199px) {
      .ipa-symbol-panel {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        top: auto;
        width: auto;
        max-height: 60vh;
        overflow-y: auto;
        border-radius: 1rem 1rem 0 0;
        z-index: 15;
      }
    }
  `,
})
export class IpaSymbolPanelComponent {
  /** Детали выбранного символа. */
  readonly details = input<IpaSymbolDetails | null>(null);

  /** Режим отображения. */
  readonly mode = input<IpaDisplayMode>('simple');

  /** Похожие символы. */
  readonly similar = input<readonly string[]>([]);

  /** Закрытие панели. */
  readonly closed = output<void>();

  /** Выбор похожего символа. */
  readonly similarSelected = output<string>();

  /** Подтверждение копирования. */
  readonly copied = signal('');

  /** Человеческое описание символа для простого режима. */
  simpleDescription(details: IpaSymbolDetails): string {
    if (details.letterClass) {
      return `Глиф класса «${details.letterClass}» в инвентаре эталонной орфографии.`;
    }
    if (details.phonemeType) {
      return `Тип: ${details.phonemeType}. Нажмите «Копировать», чтобы вставить символ в текст.`;
    }
    return 'Символ международного фонетического алфавита. Нажмите «Копировать», чтобы вставить его.';
  }

  /** Esc закрывает панель. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.details()) {
      this.closed.emit();
    }
  }

  /** Копирует символ в буфер обмена и показывает подтверждение. */
  async copy(symbol: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(symbol);
      this.copied.set('Скопировано');
    } catch {
      this.copied.set('Не удалось скопировать');
    }
    setTimeout(() => this.copied.set(''), 2000);
  }
}
