import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import type {
  HanziReferenceSystemDto,
  HanziSearchFilters,
} from '../../../../entities/chinese/model';

type SortOption = { value: string; label: string };

const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'frequency', label: 'По частоте' },
  { value: 'score', label: 'По релевантности' },
];

/** Фильтры HSK/TOCFL, сортировки и размера страницы. */
@Component({
  selector: 'app-dictionary-level-filter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatFormFieldModule, MatSelectModule],
  template: `
    <div class="level-filter">
      <mat-form-field appearance="outline">
        <mat-label>Система</mat-label>
        <mat-select [value]="filters().system ?? ''" (valueChange)="onSystemChange($event)">
          <mat-option value="">Все</mat-option>
          @for (system of systemOptions(); track system.code) {
            <mat-option [value]="system.code">{{ system.name || system.code }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Уровень</mat-label>
        <mat-select
          [value]="filters().level ?? ''"
          [disabled]="levelOptions().length === 0"
          (valueChange)="onLevelChange($event)"
        >
          <mat-option value="">Все</mat-option>
          @for (level of levelOptions(); track level.level) {
            <mat-option [value]="level.level">{{ level.level }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Сортировка</mat-label>
        <mat-select [value]="filters().sort ?? 'frequency'" (valueChange)="onSortChange($event)">
          @for (option of sortOptions; track option.value) {
            <mat-option [value]="option.value">{{ option.label }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>На странице</mat-label>
        <mat-select [value]="filters().pageSize ?? 50" (valueChange)="onPageSizeChange($event)">
          @for (size of pageSizes; track size) {
            <mat-option [value]="size">{{ size }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
  `,
  styles: `
    .level-filter {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
    }

    mat-form-field {
      flex: 0 1 10rem;
    }
  `,
})
export class LevelFilterComponent {
  readonly systems = input<readonly HanziReferenceSystemDto[]>([]);
  readonly filters = input<HanziSearchFilters>({});

  readonly filtersChange = output<Partial<HanziSearchFilters>>();

  readonly sortOptions = SORT_OPTIONS;
  readonly pageSizes = [25, 50, 100] as const;

  readonly systemOptions = computed(() => {
    const seen = new Set<string>();
    return this.systems().filter((system) => {
      const code = system.code ?? '';
      if (!code || seen.has(code)) {
        return false;
      }
      seen.add(code);
      return true;
    });
  });

  readonly levelOptions = computed(() => {
    const selected = this.systemOptions().find((system) => system.code === this.filters().system);
    return selected?.levels ?? [];
  });

  onSystemChange(code: string): void {
    const system = this.systemOptions().find((item) => item.code === code);
    this.filtersChange.emit({
      system: code || undefined,
      version: system?.version,
      level: undefined,
    });
  }

  onLevelChange(level: string): void {
    this.filtersChange.emit({ level: level || undefined });
  }

  onSortChange(sort: string): void {
    this.filtersChange.emit({ sort: sort || undefined });
  }

  onPageSizeChange(pageSize: number): void {
    this.filtersChange.emit({ pageSize });
  }
}
