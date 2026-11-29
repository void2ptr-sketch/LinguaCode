import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LayoutService } from '../../shared/layout/layout.service';
import { ClassicLayoutComponent } from './layouts/classic-layout.component';
import { RailLayoutComponent } from './layouts/rail-layout.component';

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
  imports: [ClassicLayoutComponent, RailLayoutComponent],
  template: `
    @if (layoutService.isClassic()) {
      <app-classic-layout />
    } @else if (layoutService.isRail()) {
      <app-rail-layout />
    }
  `,
})
export class MainLayoutComponent {
  protected readonly layoutService = inject(LayoutService);
}
