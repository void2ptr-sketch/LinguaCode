import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LayoutService } from '../../shared/layout/layout.service';
import { LayoutStore } from '../../entities/layout/services/layout.store';
import { DesktopLayoutComponent } from './layouts/desktop-layout.component';
import { TabletLayoutComponent } from './layouts/tablet-layout.component';
import { MobileLayoutComponent } from './layouts/mobile-layout.component';

/**
 * Main layout shell — renders the active layout based on LayoutService.
 *
 * @remarks
 * Uses `@if` to conditionally render the appropriate layout component.
 * Mobile layout is rendered when `isMobile()` is true, regardless of layout type.
 * New layouts are added by importing them and adding an `@if` block.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-main-layout',
  imports: [DesktopLayoutComponent, TabletLayoutComponent, MobileLayoutComponent],
  template: `
    @if (layoutService.isClassic()) {
      <app-desktop-layout />
    } @else if (layoutService.isRail()) {
      @if (layoutStore.isMobile()) {
        <app-mobile-layout />
      } @else {
        <app-tablet-layout />
      }
    }
  `,
})
export class MainLayoutComponent {
  protected readonly layoutService = inject(LayoutService);
  protected readonly layoutStore = inject(LayoutStore);
}
