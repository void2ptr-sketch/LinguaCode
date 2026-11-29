import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Rail layout shell: dual-sidebar (rail + context panel) + router outlet.
 *
 * @remarks
 * This layout is not yet implemented. It will replace the classic layout
 * as the default. The component is a placeholder that shows a message
 * until the full implementation is ready.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-rail-layout',
  imports: [RouterOutlet],
  template: `
    <div class="rail-layout">
      <main class="rail-layout__main">
        <router-outlet />
      </main>
    </div>
  `,
  styles: [
    `
      .rail-layout {
        display: grid;
        grid-template-columns: 216px 240px 1fr;
        grid-template-areas: 'rail panel main';
        height: 100vh;
        overflow: hidden;
      }

      .rail-layout__main {
        grid-area: main;
        padding: 1.5rem;
        overflow: auto;
      }
    `,
  ],
})
export class RailLayoutComponent {}
