import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LayoutService } from '../../shared/layout/layout.service';
import { DesktopLayoutComponent } from './layouts/desktop-layout.component';
import { TabletLayoutComponent } from './layouts/tablet-layout.component';

/**
 * Main layout shell — renders the active layout based on LayoutService.
 *
 * @remarks
 * Uses `@if` to conditionally render the appropriate layout component.
 * New layouts are added by importing them and adding an `@if` block.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-main-layout',
  imports: [DesktopLayoutComponent, TabletLayoutComponent],
  template: `
    @if (layoutService.isClassic()) {
      <app-desktop-layout />
    } @else if (layoutService.isRail()) {
      <app-tablet-layout />
    }
  `,
})
export class MainLayoutComponent {
  protected readonly layoutService = inject(LayoutService);
}
