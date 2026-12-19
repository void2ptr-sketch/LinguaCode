import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterOutlet,
} from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { filter, map, startWith } from 'rxjs';

import { RoleService } from '../../../entities/auth';
import {
  IPA_HELP_CONTROLLER,
  IpaGlossaryComponent,
  IpaModeToggleComponent,
  IpaSymbolPanelComponent,
  IpaTermPopoverComponent,
  type IpaDisplayMode,
} from '../../../entities/ipa';
import { IpaDictionaryStore, IpaHelpStore } from '../../../features/ipa-dictionary';

type IpaTabId = 'vowels' | 'consonants' | 'suprasegmental' | 'catalog' | 'tools';

type IpaTab = {
  readonly id: IpaTabId;
  readonly label: string;
  readonly path: string;
  readonly prefix: string;
  readonly authorOnly?: boolean;
};

/** Подпункт второго уровня навигации. */
export type IpaSubTab = {
  readonly id: string;
  readonly label: string;
  readonly path: string;
};

/** Второй уровень навигации: подпункты каждой верхней вкладки. */
export const SUBTABS: Record<IpaTabId, readonly IpaSubTab[]> = {
  vowels: [
    { id: 'vowels/pivot', label: 'Настенная таблица', path: '/dictionary/ipa/vowels/pivot' },
    { id: 'vowels/grid', label: 'Сетка', path: '/dictionary/ipa/vowels/grid' },
  ],
  consonants: [
    {
      id: 'consonants/pivot',
      label: 'Настенная таблица',
      path: '/dictionary/ipa/consonants/pivot',
    },
    { id: 'consonants/grid', label: 'Сетка', path: '/dictionary/ipa/consonants/grid' },
    { id: 'consonants/other', label: 'Прочие знаки', path: '/dictionary/ipa/consonants/other' },
    {
      id: 'consonants/nonpulmonic',
      label: 'Непульмонические',
      path: '/dictionary/ipa/consonants/nonpulmonic',
    },
  ],
  suprasegmental: [],
  catalog: [
    { id: 'catalog/phonemes', label: 'Все фонемы', path: '/dictionary/ipa/phonemes' },
    { id: 'catalog/inventory', label: 'Инвентарь', path: '/dictionary/ipa/inventory' },
    { id: 'catalog/segment', label: 'Сегментация', path: '/dictionary/ipa/segment' },
  ],
  tools: [
    { id: 'tools/check', label: 'Сверка', path: '/dictionary/ipa/tools/check' },
    { id: 'tools/check/summary', label: 'Сводка', path: '/dictionary/ipa/tools/check/summary' },
    {
      id: 'tools/check/orphans',
      label: 'Вне инвентаря',
      path: '/dictionary/ipa/tools/check/orphans',
    },
    {
      id: 'tools/check/coverage',
      label: 'Покрытие',
      path: '/dictionary/ipa/tools/check/coverage',
    },
  ],
};

/**
 * Выбирает активный подпункт по URL методом самого длинного совпадения.
 *
 * @remarks
 * Без выбора самого длинного пути на `/tools/check/summary` активной была бы
 * «Сверка», потому что её путь — префикс остальных диагностических страниц.
 */
export const selectActiveSubTab = (url: string, subTabs: readonly IpaSubTab[]): string | null => {
  const path = url.split(/[?#]/, 1)[0] ?? url;
  let match: IpaSubTab | null = null;
  for (const sub of subTabs) {
    if (path === sub.path || path.startsWith(`${sub.path}/`)) {
      if (!match || sub.path.length > match.path.length) {
        match = sub;
      }
    }
  }
  return match?.id ?? null;
};

const TABS: readonly IpaTab[] = [
  {
    id: 'vowels',
    label: 'Гласные',
    path: '/dictionary/ipa/vowels/pivot',
    prefix: '/dictionary/ipa/vowels',
  },
  {
    id: 'consonants',
    label: 'Согласные',
    path: '/dictionary/ipa/consonants/pivot',
    prefix: '/dictionary/ipa/consonants',
  },
  {
    id: 'suprasegmental',
    label: 'Супрасегменталы',
    path: '/dictionary/ipa/suprasegmental',
    prefix: '/dictionary/ipa/suprasegmental',
  },
  {
    id: 'catalog',
    label: 'Каталог',
    path: '/dictionary/ipa/phonemes',
    prefix: '/dictionary/ipa/phonemes',
  },
  {
    id: 'tools',
    label: 'Инструменты',
    path: '/dictionary/ipa/tools/check',
    prefix: '/dictionary/ipa/tools',
    authorOnly: true,
  },
];

/** Каталог включает несколько маршрутов, не начинающихся с `/phonemes`. */
const CATALOG_PREFIXES = [
  '/dictionary/ipa/phonemes',
  '/dictionary/ipa/inventory',
  '/dictionary/ipa/segment',
];

/**
 * Оболочка IPA-словаря: вкладки, режим, панель символа и поясняющий слой.
 *
 * @remarks
 * Синхронизирует `mode`, `symbol` и `help` с query params. Панель символа
 * использует данные уже загруженного ресурса — отдельного endpoint нет.
 */
@Component({
  selector: 'app-ipa-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    RouterOutlet,
    MatButtonModule,
    MatIconModule,
    IpaModeToggleComponent,
    IpaSymbolPanelComponent,
    IpaTermPopoverComponent,
  ],
  providers: [{ provide: IPA_HELP_CONTROLLER, useExisting: IpaHelpStore }],
  template: `
    <div class="ipa-shell">
      <div class="ipa-shell__top">
        <header class="ipa-shell__header">
          <div class="ipa-shell__titles">
            <p class="ipa-shell__eyebrow">Словари</p>
            <h1 class="ipa-shell__title">IPA</h1>
          </div>
          <div class="ipa-shell__actions">
            <app-ipa-mode-toggle [mode]="mode()" (modeChange)="onModeChange($event)" />
            <button
              mat-icon-button
              type="button"
              aria-label="Глоссарий IPA"
              (click)="openGlossary()"
            >
              <mat-icon>help_outline</mat-icon>
            </button>
          </div>
        </header>

        <nav class="ipa-shell__tabs" aria-label="Разделы IPA">
          @for (tab of tabs(); track tab.id) {
            <a
              class="ipa-shell__tab"
              [class.is-active]="activeTab() === tab.id"
              [routerLink]="tab.path"
              queryParamsHandling="merge"
              [attr.aria-current]="activeTab() === tab.id ? 'page' : null"
            >
              {{ tab.label }}
            </a>
          }
        </nav>

        @if (subTabs().length) {
          <nav class="ipa-shell__subnav" aria-label="Подразделы">
            @for (sub of subTabs(); track sub.id) {
              <a
                class="ipa-shell__subtab"
                [class.is-active]="activeSubTab() === sub.id"
                [routerLink]="sub.path"
                queryParamsHandling="merge"
                [attr.aria-current]="activeSubTab() === sub.id ? 'page' : null"
              >
                {{ sub.label }}
              </a>
            }
          </nav>
        }
      </div>

      <div class="ipa-shell__body" [class.ipa-shell__body--panel]="details()">
        <main class="ipa-shell__content">
          <router-outlet />
        </main>

        @if (details()) {
          <app-ipa-symbol-panel
            [details]="details()"
            [mode]="mode()"
            [similar]="similar()"
            (closed)="store.clearSymbol()"
            (similarSelected)="store.selectSymbol($event)"
          />
        }
      </div>

      <app-ipa-term-popover
        [termId]="helpTermId()"
        (closed)="help.close()"
        (glossaryRequested)="openGlossary()"
      />
    </div>
  `,
  styles: `
    /*
     * Вариант 2: верхний блок (шапка, вкладки, поднавигация) не скроллится,
     * а контент прокручивается в отдельном контейнере. Это исключает
     * «наезд» таблиц и панели символа на шапку, а также даёт правой панели
     * корректную точку привязки для position: sticky.
     */
    :host {
      display: block;
      height: 100%;
      min-height: 0;
      box-sizing: border-box;
    }

    .ipa-shell {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1rem;
      max-width: 1500px;
      margin: 0 auto;
      height: 100%;
      min-height: 0;
      box-sizing: border-box;
    }

    .ipa-shell__top {
      flex: 0 0 auto;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding-bottom: 0.125rem;
      background: var(--mat-sys-surface, #fff);
      z-index: 2;
    }

    .ipa-shell__header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.5rem 0;
    }

    .ipa-shell__eyebrow {
      margin: 0;
      font-size: 0.6875rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-shell__title {
      margin: 0;
      font-size: 1.5rem;
    }

    .ipa-shell__actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .ipa-shell__tabs {
      display: flex;
      gap: 0.25rem;
      //      overflow-x: auto;
      border-bottom: 1px solid var(--mat-sys-outline-variant, #cac4d0);
    }

    .ipa-shell__tab {
      flex: 0 0 auto;
      padding: 0.625rem 0.875rem;
      border-bottom: 2px solid transparent;
      color: var(--mat-sys-on-surface-variant, #49454f);
      text-decoration: none;
      font-size: 0.875rem;
      white-space: nowrap;
    }

    .ipa-shell__tab.is-active {
      border-bottom-color: var(--mat-sys-primary, #6750a4);
      color: var(--mat-sys-primary, #6750a4);
      font-weight: 600;
    }

    .ipa-shell__subnav {
      display: flex;
      gap: 0.375rem;
      overflow-x: auto;
      padding-bottom: 0.125rem;
      scrollbar-width: thin;
    }

    .ipa-shell__subtab {
      flex: 0 0 auto;
      padding: 0.25rem 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 999px;
      color: var(--mat-sys-on-surface-variant, #49454f);
      text-decoration: none;
      font-size: 0.8125rem;
      white-space: nowrap;
    }

    .ipa-shell__subtab:hover {
      background: var(--mat-sys-surface-container, #f3edf7);
    }

    .ipa-shell__subtab.is-active {
      border-color: var(--mat-sys-primary, #6750a4);
      background: var(--mat-sys-primary-container, #eaddff);
      color: var(--mat-sys-on-primary-container, #21005d);
      font-weight: 600;
    }

    .ipa-shell__body {
      flex: 1 1 auto;
      min-height: 0;
      //      overflow: auto;
      overscroll-behavior: contain;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
      align-items: start;
    }

    .ipa-shell__body--panel {
      grid-template-columns: minmax(0, 1fr) minmax(0, 22rem);
    }

    /*
     * Растягиваем хост панели на высоту строки сетки, чтобы её внутренний
     * position: sticky мог «ездить» внутри скролл-контейнера .ipa-shell__body
     * и панель оставалась доступной, не уходя под верхний блок.
     */
    .ipa-shell__body--panel app-ipa-symbol-panel {
      align-self: stretch;
    }

    .ipa-shell__content {
      min-width: 0;
    }

    @media (max-width: 1199px) {
      .ipa-shell__body--panel {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 767px) {
      .ipa-shell {
        padding: 0.5rem;
      }
    }
  `,
})
export class IpaShellComponent {
  readonly store = inject(IpaDictionaryStore);
  readonly help = inject(IpaHelpStore);
  private readonly roles = inject(RoleService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  readonly mode = this.store.mode;
  readonly details = this.store.symbolDetails;
  readonly similar = this.store.similarSymbols;
  readonly helpTermId = this.help.activeTermId;

  /** Вкладки с учётом роли. */
  readonly tabs = computed(() =>
    TABS.filter((tab) => !tab.authorOnly || this.roles.canCreateContent()),
  );

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Подпункты активной вкладки с учётом роли. */
  readonly subTabs = computed<readonly IpaSubTab[]>(() => {
    const tab = this.activeTab();
    if (!tab) {
      return [];
    }
    if (tab === 'tools' && !this.roles.canCreateContent()) {
      return [];
    }
    return SUBTABS[tab];
  });

  /** Активный подпункт по текущему URL. */
  readonly activeSubTab = computed<string | null>(() =>
    selectActiveSubTab(this.url(), this.subTabs()),
  );

  /** Активная вкладка по текущему URL. */
  readonly activeTab = computed<IpaTabId | null>(() => {
    const url = this.url();
    if (url.startsWith('/dictionary/ipa/tools')) {
      return 'tools';
    }
    if (url.startsWith('/dictionary/ipa/vowels')) {
      return 'vowels';
    }
    if (url.startsWith('/dictionary/ipa/consonants')) {
      return 'consonants';
    }
    if (url.startsWith('/dictionary/ipa/suprasegmental')) {
      return 'suprasegmental';
    }
    if (CATALOG_PREFIXES.some((prefix) => url.startsWith(prefix))) {
      return 'catalog';
    }
    return null;
  });

  constructor() {
    // Восстановление состояния из URL (deep link и back/forward).
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        startWith(null),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        const params = this.deepestRoute(this.router.routerState.snapshot.root).queryParamMap;
        const mode = params.get('mode');
        if (mode === 'simple' || mode === 'pro') {
          this.store.setMode(mode);
        }
        const symbol = params.get('symbol');
        if (symbol !== this.store.selectedSymbol()) {
          this.store.selectSymbol(symbol);
        }
        const helpTerm = params.get('help');
        if (helpTerm !== this.help.activeTermId()) {
          if (helpTerm) {
            this.help.open(helpTerm);
          } else {
            this.help.close();
          }
        }
      });

    // Запись состояния в URL.
    effect(() => {
      const queryParams = {
        mode: this.mode(),
        symbol: this.store.selectedSymbol(),
        help: this.help.activeTermId(),
      };
      void this.router.navigate([], {
        queryParams,
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  /** Меняет режим отображения. */
  onModeChange(mode: IpaDisplayMode): void {
    this.store.setMode(mode);
  }

  /** Открывает глоссарий. */
  openGlossary(): void {
    this.dialog.open(IpaGlossaryComponent, {
      data: { termId: this.help.activeTermId() ?? undefined },
      width: '42rem',
      maxWidth: '95vw',
    });
  }

  /**
   * Возвращает снимок самого глубокого маршрута.
   *
   * @remarks
   * Используется `RouterStateSnapshot`, а не `ActivatedRoute`: в конструкторе
   * компонента активация дочерних маршрутов ещё не завершена, и у самого
   * глубокого `ActivatedRoute` поле `snapshot` может быть `undefined`.
   */
  private deepestRoute(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
    let current = route;
    while (current.firstChild) {
      current = current.firstChild;
    }
    return current;
  }
}
