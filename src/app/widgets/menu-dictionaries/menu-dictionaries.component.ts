import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { filter, map, startWith } from 'rxjs';
import { environment } from '../../../environments/environment';

function isDictionariesRoute(url: string): boolean {
  return url.startsWith('/dictionary');
}

/**
 * Navigation menu component for the dictionaries section. Provides access to
 * language dictionaries (Chinese/Hanzi and IPA).
 * @remarks Hidden when both dictionary feature flags are disabled, because the
 * corresponding routes are not matched in that case.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-menu-dictionaries',
  imports: [RouterLink, RouterLinkActive, MatButtonModule, MatIconModule, MatMenuModule],
  templateUrl: './menu-dictionaries.component.html',
  styleUrl: './menu-dictionaries.component.scss',
})
export class MenuDictionariesComponent {
  private readonly router = inject(Router);

  /** Whether the Hanzi dictionary entry is available. */
  readonly isHanziEnabled = environment.useHanziDictionary;

  /** Whether the IPA dictionary entry is available. */
  readonly isIpaEnabled = environment.useIpaDictionary;

  /** Whether the dictionaries section is available (driven by feature flags). */
  readonly isDictionariesEnabled = environment.useHanziDictionary || environment.useIpaDictionary;

  /**
   * Reactive signal indicating whether the current route belongs to the dictionaries section.
   *
   * @remarks
   * Derived from router events; tracks active state for the dictionaries navigation menu.
   * Matches routes starting with `/dictionary`.
   */
  readonly isDictionariesSection = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => isDictionariesRoute(this.router.url)),
      startWith(isDictionariesRoute(this.router.url)),
    ),
    { initialValue: isDictionariesRoute(this.router.url) },
  );
}
