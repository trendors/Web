import { MetaPlatform } from '../../../core/models/users/user.model';

/**
 * Words for the Instagram / Facebook connect flow: what to check before signing in, what Trendors can and
 * cannot do with the access, and how to fix each problem the API reports. Kept apart from the component
 * so the copy can change without touching the logic.
 */

export interface GuideStep {
  /** One short checklist line. */
  label: string;
  /** "How?" steps, shown when the line is opened. */
  how: string[];
}

export interface FixCard {
  title: string;
  /** Why it happened, in one sentence. */
  why: string;
  steps: string[];
  /** A way to confirm the fix worked before trying again. */
  check?: string;
}

const SWITCH_TO_PROFESSIONAL: string[] = [
  'Open Instagram and go to your profile.',
  'Tap ☰, then Settings and activity → Account type and tools.',
  'Tap Switch to professional account and choose Creator (Business works too).',
  'Pick a category such as "Digital creator". You can skip contact details. It is free and keeps your followers and posts.',
];

const RIGHT_INSTAGRAM: string[] = [
  'Instagram opens with the account you are logged in to in this browser.',
  'If it shows a different account, tap "Not you?" (or log out of Instagram first), then log in to the account you post from.',
];

const HAVE_A_PAGE: string[] = [
  'On your personal Facebook profile, open facebook.com/pages/create.',
  'Give it a name and a category such as "Digital creator", then tap Create Page. It is live at once.',
  'Make sure your own profile has Full control: switch into the Page → Settings → Page access.',
];

const SELECT_PAGE_IN_DIALOG: string[] = [
  'Facebook will ask which Pages to share. Select yours, or choose "Opt in to all current and future".',
  'Keep every permission switched on — each one is explained below under "What Trendors can see".',
  'If Facebook skips the choice, remove Trendors under Facebook → Settings → Business integrations and connect again.',
];

const LINK_INSTAGRAM_TO_PAGE: string[] = [
  'Open Instagram and go to your profile, then tap Edit profile.',
  'Under Public business information, tap Page, then Connect or create.',
  'Log in to Facebook if asked, and pick your Facebook Page (or create one). Tap Done.',
  'Or from Facebook: open your Page → Settings → Linked accounts → Instagram → Connect account.',
];

const SELECT_LINKED_PAGE: string[] = [
  'Facebook will ask which Pages to share. Select the Page your Instagram is linked to.',
  'If it also asks which Instagram accounts to share, select yours.',
  'Keep every permission switched on: each one is explained below under "What Trendors can see".',
];

/** Instagram on newer Meta apps: there is no Instagram sign-in, so it connects through the Facebook Page it is linked to. */
export const CHECKLIST_INSTAGRAM_VIA_PAGE: GuideStep[] = [
  { label: 'My Instagram is a Professional account (Creator or Business)', how: SWITCH_TO_PROFESSIONAL },
  { label: 'My Instagram is linked to a Facebook Page I manage', how: LINK_INSTAGRAM_TO_PAGE },
  { label: 'When Facebook asks, I will select that Page', how: SELECT_LINKED_PAGE },
];

export const CHECKLIST: Record<MetaPlatform, GuideStep[]> = {
  // Instagram Login: no Facebook account or Page needed, only a professional account.
  instagram: [
    { label: 'My Instagram is a Professional account (Creator or Business)', how: SWITCH_TO_PROFESSIONAL },
    { label: 'I will sign in with the Instagram account I post from', how: RIGHT_INSTAGRAM },
  ],
  facebook: [
    { label: 'I post as a Facebook Page, not only on my personal profile', how: HAVE_A_PAGE },
    { label: 'When Facebook asks, I will select my Page', how: SELECT_PAGE_IN_DIALOG },
  ],
};

export interface Trust {
  can: string[];
  cannot: string[];
  control: string;
  benefit: string;
}

const trust = (site: string, removeAt: string): Trust => ({
  can: [
    'Your account name, picture and follower count',
    'Your posts and their likes, comments, shares and views — to confirm campaign posts and pay you',
  ],
  cannot: [
    `See your password. You sign in on ${site}'s own page, never on Trendors`,
    'Post, comment or send messages as you',
    'Read your direct messages',
    'Change your account or its settings',
  ],
  control: `Disconnect here at any time, or remove Trendors in ${removeAt}. Access is stored encrypted.`,
  benefit: 'Connected creators are verified and paid automatically — no screenshots.',
});

/** Instagram connected through Facebook: the sign-in is on Facebook, and it is removed there. */
export const TRUST_INSTAGRAM_VIA_PAGE: Trust = trust('Facebook', 'Facebook → Settings → Business integrations');

/** What the access allows and does not allow. Must match the scopes the backend asks for (read-only). */
export const TRUST: Record<MetaPlatform, Trust> = {
  instagram: trust('Instagram', 'Instagram → Settings → Website permissions → Apps and websites'),
  facebook: trust('Facebook', 'Facebook → Settings → Business integrations'),
};

/** Plain words for the permissions the API may report as missing. */
export const PERMISSION_WORDS: Record<string, string> = {
  pages_show_list: 'see which Pages you manage',
  pages_read_engagement: 'see your Page and its posts',
  pages_read_user_content: 'see likes and comments on your Page posts',
  instagram_business_basic: 'see your Instagram profile and posts',
  instagram_business_manage_insights: 'see views and shares on your Instagram posts',
  instagram_basic: 'see your Instagram profile and posts',
  instagram_manage_insights: 'see views and shares on your Instagram posts',
  read_insights: 'see views on your Page posts',
};

const label = (p: MetaPlatform | null) => (p === 'facebook' ? 'Facebook' : 'Instagram');

/** The fix card for a reason the connect popup reported, or null when there is nothing to fix (a cancelled sign-in). */
export function fixFor(platform: MetaPlatform, reason: unknown, missing?: unknown, instagramVia: 'instagram' | 'facebook' | null = null): FixCard | null {
  const viaFacebook = platform === 'facebook' || instagramVia === 'facebook';
  switch (reason) {
    case 'no_instagram_on_page':
      return {
        title: 'None of your Pages has an Instagram account linked',
        why: 'Trendors reaches your Instagram through the Facebook Page it is linked to. The Pages you shared have no Instagram account linked, or you did not select the one that does.',
        steps: [...LINK_INSTAGRAM_TO_PAGE, 'Then connect Instagram again and select that Page when Facebook asks.'],
        check: 'On Instagram, Edit profile → Page should now show your Facebook Page.',
      };
    case 'cancelled':
      return null;
    case 'not_professional':
    case 'no_instagram_account':
      return {
        title: 'Your Instagram is a personal account',
        why: 'Instagram only lets apps confirm posts on Professional (Creator or Business) accounts. Switching is free and keeps your followers and posts.',
        steps: SWITCH_TO_PROFESSIONAL,
        check: 'On your Instagram profile you should now see "Professional dashboard".',
      };
    case 'no_facebook_page':
      return {
        title: 'We could not see a Facebook Page',
        why: platform === 'instagram'
          ? 'Trendors reaches your Instagram through the Facebook Page it is linked to, and no Page was shared when you signed in.'
          : 'Either no Page was selected when you signed in, or your profile does not manage the Page directly.',
        steps: [
          'No Page yet? Create one at facebook.com/pages/create — it takes two minutes.',
          'Open Facebook → Settings → Business integrations → Trendors → View and edit, and tick your Page.',
          'Page made in Meta Business Suite? Give your own profile Full control: business.facebook.com → Settings → Pages → your Page → Assign people.',
        ],
      };
    case 'permissions_missing': {
      const list = (Array.isArray(missing) ? missing : []).map((p) => PERMISSION_WORDS[String(p)] ?? String(p));
      return {
        title: 'Some access was switched off',
        why: list.length ? `Trendors needs to ${list.join(', ')}.` : 'Trendors needs every permission Facebook asks for.',
        steps: !viaFacebook
          ? ['Connect Instagram again.', 'On the Instagram screen, leave every item switched on and tap Allow.']
          : ['Open Facebook → Settings → Business integrations, find Trendors and remove it.', 'Connect Facebook again and keep every switch on.'],
      };
    }
    case 'connected_to_another_user':
      return {
        title: 'This account is already linked to another Trendors account',
        why: 'Each Instagram account or Facebook Page can belong to one Trendors creator only.',
        steps: ['Sign in to the other Trendors account and disconnect it there, or contact support if it is not yours.'],
      };
    case 'invalid_state':
      return {
        title: 'The sign-in expired',
        why: 'It took longer than 10 minutes, or was opened from another tab.',
        steps: [`Connect ${label(platform)} again from this page.`],
      };
    default:
      return {
        title: `Could not connect ${label(platform)}`,
        why: `${label(platform)} did not complete the sign-in. This is usually temporary.`,
        steps: ['Wait a minute and try again.', 'If it keeps happening, contact support.'],
      };
  }
}
