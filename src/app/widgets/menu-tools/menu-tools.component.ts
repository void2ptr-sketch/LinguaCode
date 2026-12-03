import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RoleService } from '../../entities/auth/services/role.service';
import { FeedbackStore } from '../../entities/feedback/models/feedback.store';

/**
 * Navigation menu component for the tools section. Provides links to course builder,
 * scenario builder, and card editor tools.
 * @remarks Hidden for users without ROLE_AUTHOR/ROLE_ADMIN.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-menu-tools',
  imports: [
    RouterLink,
    RouterLinkActive,
    MatBadgeModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
  ],
  templateUrl: './menu-tools.component.html',
  styleUrl: './menu-tools.component.scss',
})
export class MenuToolsComponent {
  readonly roleService = inject(RoleService);

  private readonly feedbackStore = inject(FeedbackStore);

  /** Pending feedbacks in the current user's scope (NEW + UNDER_REVIEW). */
  readonly pendingFeedback = this.feedbackStore.pendingCount;

  constructor() {
    if (this.roleService.canCreateContent()) {
      void this.feedbackStore.refreshPendingCount();
    }
  }
}
