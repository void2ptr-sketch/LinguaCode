import { ChangeDetectionStrategy, Component, inject, computed } from '@angular/core';
import { RouterOutlet, Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LayoutStore } from '../../../entities/layout/services/layout.store';
import type { NavItem, ModeDefinition } from '../../../entities/layout/models/layout.types';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-rail-layout',
  imports: [RouterOutlet, RouterModule, MatIconModule, MatTooltipModule],
  templateUrl: './rail-layout.component.html',
  styleUrl: './rail-layout.component.scss',
})
export class RailLayoutComponent {
  private readonly router = inject(Router);

  readonly store = inject(LayoutStore);

  // ── Computed layout dimensions ─────────────────────────────────

  readonly railWidthPx = computed(() => `${this.store.railWidth()}px`);
  readonly panelWidthPx = computed(() => {
    if (this.store.isMobile()) return '0px';
    if (this.store.panelCollapsed()) return '0px';
    return `${this.store.panelWidth()}px`;
  });
  readonly panelTabLeft = computed(() => {
    if (!this.store.panelCollapsed()) return 'auto';
    return `${this.store.railWidth()}px`;
  });

  readonly showPanelContent = computed(
    () => !this.store.isMobile() && !this.store.panelCollapsed(),
  );

  readonly showPanelTab = computed(() => !this.store.isMobile() && this.store.panelCollapsed());

  readonly showRailContent = computed(() => !this.store.railCollapsed());

  readonly showRailIcons = computed(() => this.store.railCollapsed());

  // ── Mode helpers ───────────────────────────────────────────────

  readonly availableModes = computed(() => this.store.availableModes());

  readonly activeMode = computed(() => this.store.activeMode());

  readonly activeNavItem = computed(() => this.store.activeNavItem());

  readonly activeModeCode = computed(() => this.store.activeModeCode());

  readonly bottomModes = computed(() => this.availableModes().filter((m) => m.group === 'bottom'));

  readonly topModes = computed(() => this.availableModes().filter((m) => m.group === 'top'));

  readonly isFocusMode = computed(() => this.store.focusMode());

  /** Обработка глобальных клавиатурных сокращений. */
  onKeydown(event: KeyboardEvent): void {
    if (this.isInInput()) return;

    switch (event.key) {
      case '[':
        event.preventDefault();
        this.store.toggleRail();
        break;
      case ']':
        event.preventDefault();
        this.store.togglePanel();
        break;
    }
  }

  private isInInput(): boolean {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      (el as HTMLElement).isContentEditable
    );
  }

  // ── Navigation ─────────────────────────────────────────────────

  navigateToItem(item: NavItem): void {
    this.store.navigateToItem(item);
  }

  navigateToModeDefault(mode: ModeDefinition): void {
    this.store.navigateToModeDefault(mode);
  }

  isActiveMode(mode: ModeDefinition): boolean {
    return this.activeModeCode() === mode.code;
  }

  isActiveItem(item: NavItem): boolean {
    const active = this.activeNavItem();
    return active?.id === item.id;
  }

  // ── Panel toggle ───────────────────────────────────────────────

  togglePanel(): void {
    this.store.togglePanel();
  }

  // ── Focus mode ─────────────────────────────────────────────────

  toggleFocusMode(): void {
    this.store.toggleFocusMode();
  }
}
