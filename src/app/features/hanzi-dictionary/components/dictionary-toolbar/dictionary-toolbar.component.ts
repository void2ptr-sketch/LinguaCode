import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import type {
  HanziReferenceSystemDto,
  HanziSearchFilters,
} from '../../../../entities/chinese/model';
import type { DictionarySearchMode } from '../../types/dictionary-search.types';
import { DictionarySearchBarComponent } from '../dictionary-search-bar/dictionary-search-bar.component';
import { LevelFilterComponent } from '../level-filter/level-filter.component';

/** Верхняя панель словаря: поиск, фильтры, каталог радикалов. */
@Component({
  selector: 'app-dictionary-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatIconModule,
    RouterLink,
    DictionarySearchBarComponent,
    LevelFilterComponent,
  ],
  template: `
    <div class="dictionary-toolbar">
      <div class="dictionary-toolbar__row">
        <app-dictionary-search-bar
          [value]="value()"
          [mode]="mode()"
          (valueChange)="valueChange.emit($event)"
          (modeChange)="modeChange.emit($event)"
          (searchRequested)="searchRequested.emit()"
        />
        <a
          mat-stroked-button
          routerLink="/dictionary/radicals"
          class="dictionary-toolbar__radicals"
        >
          <mat-icon>grid_view</mat-icon>
          Радикалы
        </a>
      </div>

      <app-dictionary-level-filter
        [systems]="systems()"
        [filters]="filters()"
        (filtersChange)="filtersChange.emit($event)"
      />
    </div>
  `,
  styles: `
    .dictionary-toolbar {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1rem;
      border-radius: 1rem;
      background: var(--mat-sys-surface-container-low, #fafafa);
    }

    .dictionary-toolbar__row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
    }

    app-dictionary-search-bar {
      flex: 1 1 24rem;
    }

    .dictionary-toolbar__radicals {
      flex: 0 0 auto;
    }
  `,
})
export class DictionaryToolbarComponent {
  readonly value = input('');
  readonly mode = input<DictionarySearchMode>('auto');
  readonly systems = input<readonly HanziReferenceSystemDto[]>([]);
  readonly filters = input<HanziSearchFilters>({});

  readonly valueChange = output<string>();
  readonly modeChange = output<DictionarySearchMode>();
  readonly filtersChange = output<Partial<HanziSearchFilters>>();
  readonly searchRequested = output<void>();
}
