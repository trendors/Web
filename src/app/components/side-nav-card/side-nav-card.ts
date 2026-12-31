import { PlatformSettingsService } from '../../core/services/settings/platform-settings.service';
import { ThemeToggle } from '../theme-toggle/theme-toggle';
import { Component, computed, DestroyRef, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, map, take } from 'rxjs';
import { selectCurrentUser } from '../../store/auth/sharedState/auth.selector';
import { NotificationActions } from '../../store/notification/notification.action';
import { logoutUser } from '../../store/auth/logout/logout.action';
import { selectUnreadCount } from '../../store/notification/notification.selector';
import { AsyncPipe } from '@angular/common';
import { PendingInvitesService } from '../../core/services/invitation/pending-invites.service';
import { ActiveProfileService } from '../../core/services/activeprofile.service';
import { SupportService } from '../../core/services/support/support.service';

@Component({
  selector: 'app-side-nav-card',
  standalone: true,
  imports: [AsyncPipe, RouterLink, RouterLinkActive, CommonModule, ThemeToggle],
  templateUrl: './side-nav-card.html',
  styleUrl: './side-nav-card.scss',
})
export class SideNavCard implements OnInit {
  // constructor(private router: Router, private store: Store) {} // Inject it here

  private store = inject(Store);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  pendingInvites = inject(PendingInvitesService).count;
  legacyOn = inject(PlatformSettingsService).legacyOn;
  private support = inject(SupportService);
  /** Conversations with a reply from Trendors not read yet. */
  supportUnread = this.support.unread;

  /** Find campaigns and My work are one page; the tab in the link says which one is open. */
  private readonly url = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url },
  );
  private readonly onOpportunities = computed(() => this.url().split('?')[0] === '/home/opportunities');
  readonly onFindCampaigns = computed(() => this.onOpportunities() && !/[?&]tab=(mine|requests|progress|done)\b/.test(this.url()));
  readonly onMyWork = computed(() => this.onOpportunities() && !this.onFindCampaigns());
  unreadCount$ = this.store.select(selectUnreadCount);
  currentUser$ = this.store.select(selectCurrentUser);

  private profileService = inject(ActiveProfileService);
    activeProfile = this.profileService.activeProfile;    
  

  ngOnInit() {
    this.currentUser$.pipe(take(1)).subscribe((user) => { if (user?.id) this.support.refreshUnread(); });
    this.currentUser$.pipe(take(1)).subscribe((user) => {
      if (user?.id) {
        this.store.dispatch(NotificationActions.loadNotifications({ trendorId: user.trendors_id as string }));
      }
    });
    // Keep the active profile in sync on every user change, even on pages
    // without the user card (late-arriving relations included).
    this.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => {
      this.profileService.init(user);
    });
  }
  

  routeTo(path: string) {
    this.router.navigate([path]);
  }

  logout() {
    // Go through the store so token/user/activeProfile are all cleared.
    this.store.dispatch(logoutUser());
  }
}
