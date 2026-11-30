import { ChangeDetectionStrategy, Component, inject, computed } from '@angular/core';
import { RouterOutlet, Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';

import { LayoutStore } from '../../../entities/layout/services/layout.store';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { UserStore } from '../../../entities/user/model/user.store';
import { LastVisitedUrlService } from '../../../entities/auth/services/last-visited-url.service';
import type { NavItem, ModeDefinition } from '../../../entities/layout/models/layout.types';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-tablet-layout',
  imports: [
    RouterOutlet,
    RouterModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatButtonModule,
    MatDividerModule,
  ],
  templateUrl: './tablet-layout.component.html',
  styleUrl: './tablet-layout.component.scss',
})
export class TabletLayoutComponent {
  private readonly router = inject(Router);
  private readonly authStore = inject(AuthStore);
  private readonly userStore = inject(UserStore);
  private readonly lastVisitedUrl = inject(LastVisitedUrlService);

  readonly store = inject(LayoutStore);

  // ── Auth state ────────────────────────────────────────────────

  readonly displayName = computed(
    () => this.authStore.user()?.displayName ?? this.userStore.displayName(),
  );

  readonly isAuthenticated = this.authStore.isAuthenticated;

  async logout(): Promise<void> {
    this.lastVisitedUrl.remember(this.router.url);
    await this.authStore.logout();
    void this.router.navigate(['/login']);
  }

  // ── Computed layout dimensions ─────────────────────────────────

  readonly railWidthPx = computed(() => `${this.store.railWidth()}px`);
  readonly panelWidthPx = computed(() => {
    if (this.store.isMobile()) return '0px';
    if (this.store.panelCollapsed()) return '72px';
    return `${this.store.panelWidth()}px`;
  });

  readonly showPanelContent = computed(
    () => !this.store.isMobile() && !this.store.panelCollapsed(),
  );

  readonly showPanelIcons = computed(() => !this.store.isMobile() && this.store.panelCollapsed());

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
