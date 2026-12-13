import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';

import type { HanziRadicalDto } from '../../../entities/chinese/model';
import { DictionaryStore, RadicalPickerComponent } from '../../../features/hanzi-dictionary';

/** Каталог 214 радикалов Канси. */
@Component({
  selector: 'app-hanzi-radicals-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, RadicalPickerComponent],
  template: `
    <div class="radicals">
      <header class="radicals__header">
        <div>
          <h1>Радикалы Канси</h1>
          <p>Выберите радикал, чтобы подставить его глиф в строку поиска.</p>
        </div>
        <span class="radicals__count">{{ store.radicals().length }} / 214</span>
      </header>

      @if (loading()) {
        <div class="radicals__state">
          <mat-spinner diameter="32" />
          <span>Загружаем радикалы…</span>
        </div>
      } @else if (error()) {
        <div class="radicals__state radicals__state--error">
          <mat-icon>error_outline</mat-icon>
          <span>Не удалось загрузить радикалы.</span>
        </div>
      } @else {
        <app-dictionary-radical-picker
          [radicals]="store.radicals()"
          [selected]="selected()"
          (radicalSelected)="openRadical($event)"
        />
      }
    </div>
  `,
  styles: `
    .radicals {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1rem;
    }

    .radicals__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
    }

    .radicals__header h1 {
      margin: 0 0 0.25rem;
      font-size: 1.5rem;
    }

    .radicals__header p {
      margin: 0;
      opacity: 0.8;
    }

    .radicals__count {
      font-size: 0.875rem;
      opacity: 0.7;
    }

    .radicals__state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 2rem 1rem;
    }

    .radicals__state--error {
      color: var(--mat-sys-error, #b3261e);
    }
  `,
})
export class HanziRadicalsPageComponent {
  readonly store = inject(DictionaryStore);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly selected = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  openRadical(radical: HanziRadicalDto): void {
    if (!radical.glyph) {
      return;
    }
    this.selected.set(radical.glyph);
    // Выбор радикала подставляет его глиф в строку поиска и запускает поиск:
    // DictionaryShell читает `q`/`mode` из query params.
    void this.router.navigate(['/dictionary'], {
      queryParams: { q: radical.glyph, mode: 'glyph' },
    });
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      await this.store.loadRadicals();
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
