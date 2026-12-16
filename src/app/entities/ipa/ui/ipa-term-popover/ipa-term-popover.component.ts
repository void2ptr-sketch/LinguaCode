import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  input,
  output,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { findIpaTerm } from '../../lib';

/**
 * Всплывающее пояснение термина (поповер).
 *
 * @remarks
 * Закрывается по Esc и кнопкой. Рендерится shell-ом поверх контента, поэтому
 * не блокирует таблицу.
 */
@Component({
  selector: 'app-ipa-term-popover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (term(); as current) {
      <aside class="ipa-term-popover" role="dialog" aria-modal="false" aria-live="polite">
        <header class="ipa-term-popover__header">
          <strong>{{ current.term }}</strong>
          <button
            mat-icon-button
            type="button"
            aria-label="Закрыть пояснение"
            (click)="closed.emit()"
          >
            <mat-icon>close</mat-icon>
          </button>
        </header>
        <p class="ipa-term-popover__simple">{{ current.simple }}</p>
        <p>{{ current.definition }}</p>
        <p class="ipa-term-popover__example"><em>Пример:</em> {{ current.example }}</p>
        <button mat-button type="button" (click)="glossaryRequested.emit()">
          Открыть глоссарий
        </button>
      </aside>
    }
  `,
  styles: `
    .ipa-term-popover {
      position: fixed;
      right: 1rem;
      bottom: 1rem;
      z-index: 20;
      width: min(22rem, calc(100vw - 2rem));
      padding: 1rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.75rem;
      background: var(--mat-sys-surface-container-high, #ece6f0);
      box-shadow: 0 8px 24px rgb(0 0 0 / 18%);
    }

    .ipa-term-popover__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .ipa-term-popover__simple {
      font-weight: 600;
    }

    .ipa-term-popover__example {
      color: var(--mat-sys-on-surface-variant, #49454f);
      font-size: 0.875rem;
    }
  `,
})
export class IpaTermPopoverComponent {
  /** Id открытого термина или `null`. */
  readonly termId = input<string | null>(null);

  /** Термин из реестра. */
  readonly term = computed(() => findIpaTerm(this.termId()));

  /** Закрытие поповера. */
  readonly closed = output<void>();

  /** Запрос открытия полного глоссария. */
  readonly glossaryRequested = output<void>();

  /** Esc закрывает пояснение. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.termId()) {
      this.closed.emit();
    }
  }
}
