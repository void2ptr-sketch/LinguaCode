import { Injectable, signal } from '@angular/core';

/** Available layout types for the application. */
export type LayoutType = 'classic' | 'rail';

/** Layouts that are currently implemented. */
const IMPLEMENTED_LAYOUTS: ReadonlySet<LayoutType> = new Set(['classic']);

/** Default layout when no preference is stored. */
const DEFAULT_LAYOUT: LayoutType = 'classic';

/** LocalStorage key for layout preference. */
const LAYOUT_STORAGE_KEY = 'app_layout';

/**
 * Service for managing application layout selection.
 *
 * @remarks
 * Stores the selected layout in localStorage. Provides methods to switch
 * between layouts and check layout availability. New layouts can be added
 * by registering them in `IMPLEMENTED_LAYOUTS`.
 */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly _currentLayout = signal<LayoutType>(this._loadLayout());

  /** Currently active layout type. */
  readonly currentLayout = this._currentLayout.asReadonly();

  /** Whether the classic layout (header + sidebar + footer) is active. */
  readonly isClassic = signal(false);

  /** Whether the rail layout (dual sidebar) is active. */
  readonly isRail = signal(false);

  constructor() {
    this._updateFlags();
  }

  /**
   * Switches to the specified layout.
   *
   * @param layout - The layout type to switch to.
   * @returns `true` if the layout was switched, `false` if the layout is not implemented.
   * @remarks
   * If the target layout is not in `IMPLEMENTED_LAYOUTS`, the switch is rejected
   * and the current layout remains unchanged.
   */
  switchLayout(layout: LayoutType): boolean {
    if (!IMPLEMENTED_LAYOUTS.has(layout)) {
      return false;
    }

    this._currentLayout.set(layout);
    this._saveLayout(layout);
    this._updateFlags();
    return true;
  }

  /**
   * Toggles between the currently active layout and the next available layout.
   *
   * @returns `true` if the layout was toggled, `false` if no other layout is available.
   */
  toggleLayout(): boolean {
    const current = this._currentLayout();
    const available = Array.from(IMPLEMENTED_LAYOUTS);
    const currentIndex = available.indexOf(current);
    const nextIndex = (currentIndex + 1) % available.length;

    if (nextIndex === currentIndex) {
      return false;
    }

    return this.switchLayout(available[nextIndex]);
  }

  /**
   * Checks if a layout is available for switching.
   *
   * @param layout - The layout type to check.
   * @returns `true` if the layout is implemented and available.
   */
  isLayoutAvailable(layout: LayoutType): boolean {
    return IMPLEMENTED_LAYOUTS.has(layout);
  }

  /**
   * Gets the label for a layout type.
   *
   * @param layout - The layout type.
   * @returns Human-readable label in Russian.
   */
  getLayoutLabel(layout: LayoutType): string {
    switch (layout) {
      case 'classic':
        return 'Классический макет';
      case 'rail':
        return 'Двухпанельный макет';
    }
  }

  /**
   * Gets the label for the currently active layout.
   */
  getCurrentLayoutLabel(): string {
    return this.getLayoutLabel(this._currentLayout());
  }

  // ── Private methods ───────────────────────────────────────────

  private _loadLayout(): LayoutType {
    try {
      const stored = localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (stored && IMPLEMENTED_LAYOUTS.has(stored as LayoutType)) {
        return stored as LayoutType;
      }
    } catch {
      // localStorage unavailable — use default
    }
    return DEFAULT_LAYOUT;
  }

  private _saveLayout(layout: LayoutType): void {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, layout);
    } catch {
      // localStorage unavailable — silent fail
    }
  }

  private _updateFlags(): void {
    const layout = this._currentLayout();
    this.isClassic.set(layout === 'classic');
    this.isRail.set(layout === 'rail');
  }
}
