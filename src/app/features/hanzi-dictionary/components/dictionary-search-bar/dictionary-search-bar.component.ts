import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { PinyinKeyboardComponent } from '../../../../entities/chinese/ui';
import type { DictionarySearchMode } from '../../types/dictionary-search.types';

type SearchModeOption = { value: DictionarySearchMode; label: string };

const SEARCH_MODES: readonly SearchModeOption[] = [
  { value: 'auto', label: 'Авто' },
  { value: 'glyph', label: 'Иероглиф' },
  { value: 'pinyin', label: 'Пиньинь' },
  { value: 'definition', label: 'Значение' },
];

/** Строка поиска словаря с режимами и экранной клавиатурой пиньиня. */
@Component({
  selector: 'app-dictionary-search-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    PinyinKeyboardComponent,
  ],
  template: `
    <div class="dictionary-search-bar">
      <mat-form-field appearance="outline" class="dictionary-search-bar__input">
        <mat-label>Иероглиф, пиньинь или значение</mat-label>
        <input
          matInput
          type="search"
          autocomplete="off"
          [value]="value()"
          (input)="onInput($event)"
          (keydown.enter)="searchRequested.emit()"
        />
        @if (value()) {
          <button matSuffix mat-icon-button aria-label="Очистить" type="button" (click)="clear()">
            <mat-icon>close</mat-icon>
          </button>
        }
      </mat-form-field>

      <mat-form-field appearance="outline" class="dictionary-search-bar__mode">
        <mat-label>Режим</mat-label>
        <mat-select [value]="mode()" (valueChange)="modeChange.emit($event)">
          @for (option of modes; track option.value) {
            <mat-option [value]="option.value">{{ option.label }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <button
        mat-stroked-button
        type="button"
        [attr.aria-expanded]="keyboardOpen()"
        (click)="keyboardOpen.set(!keyboardOpen())"
      >
        <mat-icon>keyboard</mat-icon>
        Пиньинь
      </button>

      <button mat-flat-button color="primary" type="button" (click)="searchRequested.emit()">
        <mat-icon>search</mat-icon>
        Найти
      </button>
    </div>

    @if (keyboardOpen()) {
      <app-pinyin-keyboard [value]="value()" (valueChange)="onKeyboardValue($event)" />
    }
  `,
  styles: `
    .dictionary-search-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
    }

    .dictionary-search-bar__input {
      flex: 1 1 18rem;
    }

    .dictionary-search-bar__mode {
      flex: 0 1 10rem;
    }
  `,
})
export class DictionarySearchBarComponent {
  readonly value = input('');
  readonly mode = input<DictionarySearchMode>('auto');

  readonly valueChange = output<string>();
  readonly modeChange = output<DictionarySearchMode>();
  readonly searchRequested = output<void>();

  readonly modes = SEARCH_MODES;
  readonly keyboardOpen = signal(false);

  onInput(event: Event): void {
    this.valueChange.emit((event.target as HTMLInputElement).value);
  }

  onKeyboardValue(value: string): void {
    this.valueChange.emit(value);
  }

  clear(): void {
    this.valueChange.emit('');
  }
}
