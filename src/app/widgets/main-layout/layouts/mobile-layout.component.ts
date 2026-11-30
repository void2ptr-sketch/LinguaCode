import { ChangeDetectionStrategy, Component, inject, computed, HostListener } from '@angular/core';
import { RouterOutlet, Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';

import { LayoutStore } from '../../../entities/layout/services/layout.store';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { UserStore } from '../../../entities/user/model/user.store';
import { LastVisitedUrlService } from '../../../entities/auth/services/last-visited-url.service';
import type { NavItem, ModeDefinition } from '../../../entities/layout/models/layout.types';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-mobile-layout',
  imports: [
    RouterOutlet,
    RouterModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatButtonModule,
  ],
  templateUrl: './mobile-layout.component.html',
  styleUrl: './mobile-layout.component.scss',
})
export class MobileLayoutComponent {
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

  // ── Mode helpers ───────────────────────────────────────────────

  readonly availableModes = computed(() => this.store.availableModes());

  readonly activeMode = computed(() => this.store.activeMode());

  readonly activeNavItem = computed(() => this.store.activeNavItem());

  readonly activeModeCode = computed(() => this.store.activeModeCode());

  readonly topModes = computed(() => this.availableModes().filter((m) => m.group === 'top'));

  readonly isFocusMode = computed(() => this.store.focusMode());

  // ── Bottom nav items ───────────────────────────────────────────

  readonly bottomNavItems = computed(() => {
    const mode = this.activeMode();
    return mode?.items ?? [];
  });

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

  // ── Focus mode ─────────────────────────────────────────────────

  toggleFocusMode(): void {
    this.store.toggleFocusMode();
  }

  // ── Scroll detection for bottom nav auto-hide ──────────────────

  private _lastScrollY = 0;
  private _isBottomNavHidden = false;

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.isFocusMode()) return;

    const currentScrollY = window.scrollY;

    if (currentScrollY > this._lastScrollY && currentScrollY > 64) {
      this._isBottomNavHidden = true;
    } else if (currentScrollY <= this._lastScrollY) {
      this._isBottomNavHidden = false;
    }

    this._lastScrollY = currentScrollY;
  }

  get isBottomNavHidden(): boolean {
    return this._isBottomNavHidden;
  }
}
