/**
 * Signal-стор управления состоянием rail-оболочки.
 *
 * @remarks
 * Управляет:
 * - Свёрнутостью primary rail и контекстной панели.
 * - Шириной контекстной панели (desktop).
 * - Определением текущего режима из URL.
 * - Активным пунктом навигации.
 *
 * Состояния railCollapsed и panelCollapsed сохраняются в localStorage.
 */

import { Injectable, computed, signal, inject, effect } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { MODES, MODE_MAP } from '../models/modes';
import type { ModeCode, NavItem } from '../models/layout.types';
import { RoleService } from '../../auth/services/role.service';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';

/** Ключи localStorage. */
const RAIL_COLLAPSED_KEY = 'layout_rail_collapsed';
const PANEL_COLLAPSED_KEY = 'layout_panel_collapsed';
const PANEL_WIDTH_KEY = 'layout_panel_width';
const PANEL_DEFAULT_WIDTH = 240; // 15rem
const PANEL_MIN_WIDTH = 208; // 13rem
const PANEL_MAX_WIDTH = 352; // 22rem

/** Брейкпоинты (px). */
const BREAKPOINTS = {
  mobile: 768,
  desktop: 1200,
} as const;

@Injectable({ providedIn: 'root' })
export class LayoutStore {
  private readonly router = inject(Router);
  private readonly roleService = inject(RoleService);
  private readonly logger = inject(AppLoggerService);

  // ── Rail state ─────────────────────────────────────────────────

  readonly railCollapsed = signal<boolean>(this._loadBool(RAIL_COLLAPSED_KEY, false));

  readonly railWidth = computed(() => (this.railCollapsed() ? 72 : 216));

  readonly toggleRail = () => this.railCollapsed.update((v) => !v);

  // ── Panel state ────────────────────────────────────────────────

  readonly panelCollapsed = signal<boolean>(this._loadBool(PANEL_COLLAPSED_KEY, false));

  readonly panelWidth = signal<number>(this._loadWidth());

  readonly panelMinWidth = PANEL_MIN_WIDTH;
  readonly panelMaxWidth = PANEL_MAX_WIDTH;

  readonly togglePanel = () => this.panelCollapsed.update((v) => !v);

  readonly setPanelWidth = (width: number) => {
    const clamped = Math.max(PANEL_MIN_WIDTH, Math.min(PANEL_MAX_WIDTH, width));
    this.panelWidth.set(clamped);
    this._saveWidth(clamped);
  };

  // ── Responsive state ───────────────────────────────────────────

  readonly isMobile = signal<boolean>(this._isBelowBreakpoint(BREAKPOINTS.mobile));
  readonly isTablet = computed(
    () => !this.isMobile() && !this._isBelowBreakpoint(BREAKPOINTS.desktop),
  );
  readonly isDesktop = computed(() => !this.isMobile() && !this.isTablet());

  // ── Mode state ─────────────────────────────────────────────────

  readonly availableModes = computed(() => {
    const roles = this.roleService.roles();
    return MODES.filter((m) => m.alwaysAvailable || m.roles.some((r) => roles.includes(r)));
  });

  readonly activeModeCode = signal<ModeCode | null>(this._detectModeFromUrl());

  readonly activeMode = computed(() => {
    const code = this.activeModeCode();
    return code ? MODE_MAP[code] : null;
  });

  readonly activeNavItem = signal<NavItem | null>(this._detectActiveItem());

  // ── Focus mode ─────────────────────────────────────────────────

  readonly focusMode = signal<boolean>(false);

  readonly toggleFocusMode = () => this.focusMode.update((v) => !v);

  // ── Effects ────────────────────────────────────────────────────

  constructor() {
    // Persist rail collapse
    effect(() => {
      this._saveBool(RAIL_COLLAPSED_KEY, this.railCollapsed());
    });

    // Persist panel collapse
    effect(() => {
      this._saveBool(PANEL_COLLAPSED_KEY, this.panelCollapsed());
    });

    // Listen for route changes to update active mode/item
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this._onRouteChanged();
      });

    // Listen for resize
    this._setupResizeListener();
  }

  // ── Actions ────────────────────────────────────────────────────

  /** Навигация к пункту режима. */
  navigateToItem(item: NavItem): void {
    // Несколько пунктов режима могут вести на один и тот же маршрут
    // (`/user`, `/admin`, `/help`). В этом случае Router не сгенерирует
    // NavigationEnd (URL не меняется), поэтому фиксируем выбор явно —
    // иначе подсветка остаётся на первом (верхнем) пункте списка.
    this.activeNavItem.set(item);
    void this.router.navigate([item.route]);
  }

  /** Навигация на дефолтный маршрут режима. */
  navigateToModeDefault(mode: ReturnType<LayoutStore['activeMode']>): void {
    if (!mode) return;
    // При выборе режима подсвечиваем его пункт по умолчанию. Нужно и для
    // случая повторного клика по уже активному режиму (URL не меняется,
    // NavigationEnd не приходит).
    this.activeNavItem.set(
      mode.items.find((item) => item.route === mode.defaultRoute) ?? null,
    );
    void this.router.navigate([mode.defaultRoute]);
  }

  // ── Private helpers ────────────────────────────────────────────

  private _onRouteChanged(): void {
    const code = this._detectModeFromUrl();
    this.activeModeCode.set(code);
    this.activeNavItem.set(this._detectActiveItem());
  }

  private _detectModeFromUrl(): ModeCode | null {
    const path = this.router.url.replace(/^\/#/, '').replace(/^\//, '') || '/';
    const fullPath = '/' + path;

    // Check available modes only
    const available = this.availableModes();
    for (const mode of available) {
      for (const prefix of mode.routePrefixes) {
        if (fullPath === prefix || fullPath.startsWith(prefix + '/') || fullPath === '/') {
          // Default route maps to 'learning'
          if (prefix === '/' || fullPath === '/') return 'learning';
          return mode.code;
        }
      }
    }
    return 'learning';
  }

  private _detectActiveItem(): NavItem | null {
    const mode = this.activeMode();
    if (!mode) return null;

    const path = this.router.url.replace(/^\/#/, '').split('?')[0];

    // Выбираем наиболее специфичное (самое длинное) совпадение маршрута,
    // иначе пункт с коротким маршрутом (`/help`) перекрывает вложенный
    // (`/help/scenarios`) и подсветка «залипает» на верхнем элементе.
    let best: NavItem | null = null;
    let bestLength = -1;
    for (const item of mode.items) {
      const route = item.route;
      const matches = path === route || path.startsWith(route.endsWith('/') ? route : route + '/');
      if (matches && route.length > bestLength) {
        best = item;
        bestLength = route.length;
      }
    }
    return best;
  }

  private _isBelowBreakpoint(breakpoint: number): boolean {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < breakpoint;
  }

  private _setupResizeListener(): void {
    if (typeof window === 'undefined') return;

    let rafId: number | null = null;
    const onResize = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        this.isMobile.set(this._isBelowBreakpoint(BREAKPOINTS.mobile));
      });
    };

    window.addEventListener('resize', onResize, { passive: true });

    // Cleanup via DestroyRef would be ideal, but for a root service
    // we accept the minor leak (happens once per app lifetime).
    this._cleanupResize = onResize;
  }

  private _cleanupResize?: EventListener;

  private _loadBool(key: string, fallback: boolean): boolean {
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null) return stored === 'true';
    } catch {
      // localStorage unavailable
    }
    return fallback;
  }

  private _saveBool(key: string, value: boolean): void {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // localStorage unavailable
    }
  }

  private _loadWidth(): number {
    try {
      const stored = localStorage.getItem(PANEL_WIDTH_KEY);
      if (stored) {
        const w = Number(stored);
        if (w >= PANEL_MIN_WIDTH && w <= PANEL_MAX_WIDTH) return w;
      }
    } catch {
      // localStorage unavailable
    }
    return PANEL_DEFAULT_WIDTH;
  }

  private _saveWidth(width: number): void {
    try {
      localStorage.setItem(PANEL_WIDTH_KEY, String(width));
    } catch {
      // localStorage unavailable
    }
  }
}
