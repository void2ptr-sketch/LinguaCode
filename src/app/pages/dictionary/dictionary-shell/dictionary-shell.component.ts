import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import {
  DictionaryStore,
  DictionaryToolbarComponent,
  SearchResultsComponent,
  countHanziGraphemes,
  detectScript,
  type DictionarySearchMode,
} from '../../../features/hanzi-dictionary';
import type {
  HanziLexemeSummaryDto,
  HanziSearchFilters,
  HanziSearchItemDto,
} from '../../../entities/chinese/model';

const SEARCH_MODES: readonly DictionarySearchMode[] = ['auto', 'glyph', 'pinyin', 'definition'];

const parseMode = (value: string | null): DictionarySearchMode =>
  SEARCH_MODES.includes(value as DictionarySearchMode) ? (value as DictionarySearchMode) : 'auto';

const parseNumber = (value: string | null): number | undefined => {
  if (value === null || value.trim() === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/**
 * Оболочка словаря: панель поиска и master-detail (результаты + статья).
 *
 * @remarks
 * Состояние поиска синхронизировано с query params, что даёт shareable-ссылки
 * и корректный back/forward. На mobile при открытой статье список скрывается.
 */
@Component({
  selector: 'app-dictionary-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, DictionaryToolbarComponent, SearchResultsComponent],
  template: `
    <div class="dictionary-shell" [class.dictionary-shell--article-open]="isArticleOpen()">
      <app-dictionary-toolbar
        [value]="query()"
        [mode]="mode()"
        [systems]="store.referenceSystems()"
        [filters]="store.filters()"
        (valueChange)="onValueChange($event)"
        (modeChange)="onModeChange($event)"
        (filtersChange)="onFiltersChange($event)"
        (searchRequested)="commitSearch()"
      />

      <div class="dictionary-shell__body" [class.dictionary-shell__body--single]="!showResults()">
        @if (showResults()) {
          <aside class="dictionary-shell__results">
            <app-dictionary-search-results
              [state]="store.searchState()"
              [palladius]="store.palladiusQuery()"
              (openGlyph)="openGlyph($event)"
              (openLexeme)="openLexeme($event)"
              (loadMore)="onLoadMore()"
            />
          </aside>
        }
        <section class="dictionary-shell__article">
          <router-outlet />
        </section>
      </div>
    </div>
  `,
  styles: `
    .dictionary-shell {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1rem;
      max-width: 1400px;
      margin: 0 auto;
    }

    .dictionary-shell__body {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    @media (min-width: 768px) {
      .dictionary-shell__body {
        grid-template-columns: minmax(20rem, 38%) minmax(0, 1fr);
        align-items: start;
      }

      .dictionary-shell__body--single {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 767px) {
      .dictionary-shell--article-open .dictionary-shell__results {
        display: none;
      }
    }
  `,
})
export class DictionaryShellComponent {
  readonly store = inject(DictionaryStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly query = signal('');
  readonly mode = signal<DictionarySearchMode>('auto');

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  readonly isArticleOpen = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => /^\/dictionary\/(entry|lexeme)\//.test(event.urlAfterRedirects)),
      startWith(/^\/dictionary\/(entry|lexeme)\//.test(this.router.url)),
    ),
    { initialValue: false },
  );

  /** Список результатов скрыт на экранах разбора фразы и каталога радикалов. */
  readonly showResults = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => !/^\/dictionary\/(phrase|radicals)/.test(event.urlAfterRedirects)),
      startWith(!/^\/dictionary\/(phrase|radicals)/.test(this.router.url)),
    ),
    { initialValue: true },
  );

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const query = params.get('q') ?? '';
      const mode = parseMode(params.get('mode'));
      const filters: HanziSearchFilters = {
        scheme: params.get('scheme') ?? undefined,
        system: params.get('system') ?? undefined,
        version: params.get('version') ?? undefined,
        level: params.get('level') ?? undefined,
        radical: params.get('radical') ?? undefined,
        pageSize: parseNumber(params.get('pageSize')) ?? 50,
        sort: params.get('sort') ?? 'frequency',
      };

      this.query.set(query);
      this.mode.set(mode);
      this.store.filters.set(filters);

      if (query.trim()) {
        void this.store.search(query, mode);
      }
    });

    void this.store.loadReferenceSystems().catch(() => {
      // Справочник систем необязателен для базового поиска.
    });
  }

  onValueChange(value: string): void {
    this.query.set(value);
    this.scheduleSearch(value);
  }

  onModeChange(mode: DictionarySearchMode): void {
    this.mode.set(mode);
    this.commitSearch();
  }

  onFiltersChange(patch: Partial<HanziSearchFilters>): void {
    this.store.updateFilters(patch);
    this.commitSearch();
  }

  openGlyph(item: HanziSearchItemDto): void {
    if (!item.glyph) {
      return;
    }
    void this.router.navigate(['/dictionary/entry', item.glyph], {
      queryParamsHandling: 'preserve',
    });
  }

  openLexeme(item: HanziLexemeSummaryDto): void {
    if (!item.id) {
      return;
    }
    void this.router.navigate(['/dictionary/lexeme', item.id], {
      queryParamsHandling: 'preserve',
    });
  }

  /** Догружает следующую страницу слов. */
  onLoadMore(): void {
    void this.store.loadMoreLexemes();
  }

  commitSearch(): void {
    this.cancelDebounce();
    const filters = this.store.filters();
    void this.router.navigate(['/dictionary'], {
      queryParams: {
        q: this.query().trim() || null,
        mode: this.mode() === 'auto' ? null : this.mode(),
        scheme: filters.scheme ?? null,
        system: filters.system ?? null,
        version: filters.version ?? null,
        level: filters.level ?? null,
        radical: filters.radical ?? null,
        pageSize: filters.pageSize ?? 50,
        sort: filters.sort ?? 'frequency',
      },
    });
  }

  private scheduleSearch(value: string): void {
    this.cancelDebounce();

    const script = detectScript(value);
    const enoughInput =
      script === 'hanzi' ? countHanziGraphemes(value) >= 1 : value.trim().length >= 2;

    if (!enoughInput && value.trim()) {
      return;
    }

    this.debounceTimer = setTimeout(() => this.commitSearch(), 300);
  }

  private cancelDebounce(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }
}
