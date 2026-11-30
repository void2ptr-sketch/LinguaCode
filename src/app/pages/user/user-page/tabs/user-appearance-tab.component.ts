import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatOptionModule } from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { UserProfileDraftService } from '../user-profile-draft.service';
import { LayoutService } from '../../../../shared/layout/layout.service';

/**
 * Tab «Внешний вид»: theme, color scheme, card font size and fullscreen
 * focus preference.
 *
 * @remarks
 * Binds to the shared `UserProfileDraftService` drafts; nothing is saved
 * until the page's "Сохранить" button commits all tabs.
 */
@Component({
  selector: 'app-user-appearance-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatOptionModule,
    MatSelectModule,
    MatSlideToggleModule,
  ],
  styleUrl: '../user-page.component.scss',
  templateUrl: './user-appearance-tab.component.html',
})
export class UserAppearanceTabComponent {
  /** Shared draft state provided by `UserPageComponent`. */
  protected readonly drafts = inject(UserProfileDraftService);

  private readonly layoutService = inject(LayoutService);

  /** Current layout type. */
  readonly currentLayout = this.layoutService.currentLayout;

  /** Whether classic layout is active. */
  readonly isClassic = this.layoutService.isClassic;

  /** Whether rail layout is available. */
  readonly isRailAvailable = () => this.layoutService.isLayoutAvailable('rail');

  /** Label for the current layout. */
  readonly currentLayoutLabel = () => this.layoutService.getCurrentLayoutLabel();

  /** Switches to the specified layout. */
  switchLayout(layout: 'classic' | 'rail'): void {
    this.layoutService.switchLayout(layout);
  }

  /** Gets the label for a layout type. */
  getLayoutLabel(layout: 'classic' | 'rail'): string {
    return this.layoutService.getLayoutLabel(layout);
  }
}
