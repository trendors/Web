import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { authGuard } from './core/guard/auth-guard';
import { PlatformSettingsService } from './core/services/settings/platform-settings.service';

/** Share & earn and the older campaign pages are switched off unless an admin turns them on: send people to packages. */
const legacyOnly = (fallback: string): CanActivateFn => () =>
  inject(PlatformSettingsService).legacyOn() || inject(Router).parseUrl(fallback);
import { Onboarding } from './components/onboarding/onboarding';

export const routes: Routes = [
  // {
  //   path: '',
  //   redirectTo: 'login',
  //   pathMatch: 'full',
  // },
    { path: '', loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing) },
    // Sign-up: asks brand or creator, then the details. The home page's buttons say which (?as=brand|creator).
    { path: 'signup', component: Onboarding },

  {
    path: 'home',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/layout/home/home').then((m) => m.Home),
    children: [
      { path: '', redirectTo: 'posts', pathMatch: 'full' },
      {
        path: 'posts',
        loadComponent: () => import('./pages/layout/posts/posts').then((m) => m.Posts),
      },
      {
        // The campaign feed (brands and creators each have their own Home). Others' pay and terms stay private.
        path: 'explore',
        data: { explore: true },
        loadComponent: () => import('./pages/layout/posts/posts').then((m) => m.Posts),
      },
      {
        path: 'post/:id',
        loadComponent: () =>
          import('./pages/layout/single-post/single-post').then((m) => m.SinglePost),
      },
      {
        path: 'shares',
        canActivate: [legacyOnly('/home')],
        loadComponent: () => import('./pages/layout/shares/shares').then((m) => m.SharesDashboard),
      },
      { path: 'niches', redirectTo: 'profile?tab=niches', pathMatch: 'full' },
      // Old address of the package wizard: it now lives under "Create campaign".
      { path: 'plan/new', redirectTo: '/home/create-campaign/package', pathMatch: 'full' },
      {
        path: 'plan/:id/edit',
        loadComponent: () => import('./pages/layout/package-campaign/plan-wizard').then((m) => m.PlanWizard),
      },
      {
        path: 'plan/:id',
        loadComponent: () => import('./pages/layout/package-campaign/plan-manage').then((m) => m.PlanManage),
      },
      {
        path: 'share-campaign/:id',
        loadComponent: () => import('./pages/layout/share-campaign/share-manage').then((m) => m.ShareManage),
      },
      {
        path: 'opportunities',
        loadComponent: () => import('./pages/layout/package-campaign/opportunities').then((m) => m.Opportunities),
      },
      {
        path: 'collaboration/:id',
        loadComponent: () => import('./pages/layout/package-campaign/collaboration-detail').then((m) => m.CollaborationDetail),
      },
      {
        // One entry for starting a campaign; the tabs choose its kind.
        path: 'create-campaign',
        loadComponent: () =>
          import('./pages/layout/create-campaign/create-campaign-shell').then((m) => m.CreateCampaignShell),
        children: [
          { path: '', redirectTo: 'package', pathMatch: 'full' },
          {
            path: 'package',
            loadComponent: () => import('./pages/layout/package-campaign/plan-wizard').then((m) => m.PlanWizard),
          },
          {
            path: 'share',
            canActivate: [legacyOnly('/home/create-campaign/package')],
            loadComponent: () => import('./pages/layout/create-campaign/create-campaign').then((m) => m.CreateCampaign),
          },
        ],
      },
      {
        path: 'help',
        loadComponent: () => import('./pages/layout/help/help').then((m) => m.Help),
      },
      {
        path: 'help/:id',
        loadComponent: () => import('./pages/layout/help/help-thread').then((m) => m.HelpThread),
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./pages/layout/notification/notification').then((m) => m.NotificationsPage),
      },
      {
        path: 'profile',
        loadComponent: () => import('./pages/layout/profile/profile').then((m) => m.Profile),
      },
      {
        path: 'view-campaign',
        loadComponent: () =>
          import('./pages/layout/view-campaign/view-campaign').then((m) => m.ViewCampaign),
      },
      // Invites and applications now live under My work → Requests; old links and notifications land there.
      { path: 'invites-and-applications', redirectTo: '/home/opportunities?tab=requests', pathMatch: 'full' },

      {
        path: 'invite-negotiate/:id',
        loadComponent: () =>
          import('./components/invite-negotiate/invite-negotiate').then((m) => m.InviteNegotiate),
      },
      {
        path: 'view-campaign/:id',
        loadComponent: () =>
          import('./pages/layout/campaign-summary/campaign-summary').then((m) => m.CampaignSummary),
      },
      {
        path: 'view-influencer-metrics/:id',
        loadComponent: () =>
          import('./pages/layout/view-influencer-metrics/view-influencer-metrics').then((m) => m.InfluencerMetricsComponent),
      },

      {
        path: 'view-pending-influencer-metrics/:id',
        loadComponent: () =>
          import('./pages/layout/view-pending-influencer-metrics/view-pending-influencer-metrics').then((m) => m.ViewPendingInfluencerMetricsComponent),
      },
      {
        path: 'transactions',
        loadComponent: () =>
          import('./pages/layout/transaction/transaction').then((m) => m.Transaction),
      },
      {
        path: 'trending',
        loadComponent: () =>
          import('./pages/layout/trending-campaigns/trending-campaigns').then((m) => m.TrendingCampaigns),
      },
      {
        path:'negotiations',
        canActivate: [legacyOnly('/home')],
        loadComponent: () => import('./components/negotiation/negotiation').then((m) => m.Negotiation),
      }
    ],
  },

  {
    // Old sign-up address.
    path: 'register',
    redirectTo: '/signup',
    pathMatch: 'full',
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./pages/auth/forget-password/forget-password').then((m) => m.ForgetPassword),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./pages/auth/reset-password/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'change-password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/auth/change-password/change-password').then((m) => m.ChangePassword),
  },
  {
    path: 'activate',
    loadComponent: () =>
      import('./components/activate/activate').then((m) => m.ActivateComponent),
  },
  // Public legal pages (linked from TikTok, Meta and app store listings).
  { path: 'contact', loadComponent: () => import('./pages/contact/contact').then((m) => m.Contact) },
  { path: 'contact/:token', loadComponent: () => import('./pages/contact/contact').then((m) => m.Contact) },
  { path: 'terms', data: { doc: 'terms' }, loadComponent: () => import('./pages/legal/legal').then((m) => m.Legal) },
  { path: 'privacy', data: { doc: 'privacy' }, loadComponent: () => import('./pages/legal/legal').then((m) => m.Legal) },
  { path: 'acceptable-use', data: { doc: 'acceptable-use' }, loadComponent: () => import('./pages/legal/legal').then((m) => m.Legal) },
  {
    path: 'post/:id',
    loadComponent: () =>
      import('./pages/layout/single-post/single-post').then((m) => m.SinglePost),
  },

  {
    path: '**',
    redirectTo: 'login',
  },
];
