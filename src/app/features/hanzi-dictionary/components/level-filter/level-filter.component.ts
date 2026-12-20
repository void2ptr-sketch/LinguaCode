import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import type {
  HanziReferenceSystemDto,
  HanziSearchFilters,
} from '../../../../entities/chinese/model';

type SortOption = { value: string; label: string };

type SystemOption = {
  /** Уникальное значение опции: код + версия (у TOCFL бывает несколько версий). */
  value: string;
  label: string;
  system: HanziReferenceSystemDto;
};

/** Ключ системы: код + версия, чтобы не терять системы с одинаковым кодом. */
const systemOptionValue = (system: HanziReferenceSystemDto): string =>
  `${system.code ?? ''}\u0000${system.version ?? ''}`;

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
        <mat-select [value]="selectedSystemValue()" (valueChange)="onSystemChange($event)">
          <mat-option value="">Все</mat-option>
          @for (option of systemOptions(); track option.value) {
            <mat-option [value]="option.value">{{ option.label }}</mat-option>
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

  readonly systemOptions = computed<readonly SystemOption[]>(() => {
    const seen = new Set<string>();
    const options: SystemOption[] = [];
    for (const system of this.systems()) {
      const code = system.code ?? '';
      if (!code) {
        continue;
      }
      const value = systemOptionValue(system);
      if (seen.has(value)) {
        continue;
      }
      seen.add(value);
      options.push({ value, label: system.name || code, system });
    }
    return options;
  });

  /** Значение селекта: точное совпадение по коду и версии, иначе — первая система с этим кодом. */
  readonly selectedSystemValue = computed(() => {
    const { system, version } = this.filters();
    if (!system) {
      return '';
    }
    const options = this.systemOptions();
    const exact = options.find(
      (option) =>
        option.system.code === system && (option.system.version ?? '') === (version ?? ''),
    );
    return exact?.value ?? options.find((option) => option.system.code === system)?.value ?? '';
  });

  private readonly selectedSystem = computed(
    () =>
      this.systemOptions().find((option) => option.value === this.selectedSystemValue())?.system,
  );

  readonly levelOptions = computed(() => this.selectedSystem()?.levels ?? []);

  onSystemChange(value: string): void {
    const option = this.systemOptions().find((item) => item.value === value);
    this.filtersChange.emit({
      system: option?.system.code || undefined,
      version: option?.system.version,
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
