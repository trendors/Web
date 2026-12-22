import { AsyncPipe, CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Store } from '@ngrx/store';
import { take } from 'rxjs';
import { selectCurrentUser } from '../../../store/auth/sharedState/auth.selector';
import { userDisplayName } from '../../../core/utils/user-display';
import { environment } from '../../../../environments/environment';
import { UserAction } from '../../../store/user/user.action';
import { UserService } from '../../../core/services/users/user.service';
import { ToastService } from '../../../components/toast/toast.service';
import { MetaConnection, MetaConnectOption, MetaPlatform } from '../../../core/models/users/user.model';
import { CHECKLIST, CHECKLIST_INSTAGRAM_VIA_PAGE, FixCard, fixFor, TRUST, TRUST_INSTAGRAM_VIA_PAGE } from './meta-guide';
import { AccountClaim, SocialAccount, SocialAccountsService } from '../../../core/services/creator/social-accounts.service';

/** Platforms an account can be added to with a bio code. */
type ClaimPlatform = 'twitter' | 'instagram' | 'facebook' | 'tiktok';

@Component({
  selector: 'app-social-verify',
  imports: [ReactiveFormsModule,
    MatCardModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    AsyncPipe, CommonModule, FormsModule,],
  templateUrl: './social-verify.html',
  styleUrl: './social-verify.scss',
})
export class SocialVerify {
  private store = inject(Store);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);
  private users = inject(UserService);
  private socialAccounts = inject(SocialAccountsService);
  disconnecting = signal(false);

  /** Follower counts per connected platform, with when they were read; empty until loaded. */
  followerInfo = signal<SocialAccount[]>([]);
  /** The platform whose follower count is being refreshed. */
  refreshing = signal<string | null>(null);

  /* Adding an account without signing in: a code in the bio, checked by Trendors. */
  claims = signal<AccountClaim[]>([]);
  claimOpen = signal(false);
  claimBusy = signal(false);
  claimPlatform: ClaimPlatform = 'instagram';
  claimHandle = '';
  readonly claimPlatforms = [
    { id: 'instagram' as const, label: 'Instagram' },
    { id: 'twitter' as const, label: 'X' },
    { id: 'facebook' as const, label: 'Facebook Page' },
    { id: 'tiktok' as const, label: 'TikTok' },
  ];
  /** The platform whose bio-added account is being removed. */
  removing = signal<string | null>(null);
  /** TikTok sign-in: whether the server has it set up, and whether its popup is open. */
  tiktokReady = signal(false);
  tiktokBusy = signal(false);
  private tiktokListener: ((event: MessageEvent) => void) | null = null;
  private tiktokTimer: ReturnType<typeof setInterval> | null = null;

  /** Instagram and Facebook connections; null until loaded. */
  metaConnections = signal<MetaConnection[] | null>(null);
  /** The platform whose login popup is open, or being disconnected. */
  metaBusy = signal<MetaPlatform | null>(null);
  /** Accounts to pick from when a login shared several. */
  metaChoice = signal<{ platform: MetaPlatform; options: MetaConnectOption[]; choice: string } | null>(null);
  readonly metaPlatforms: { id: MetaPlatform; label: string }[] = [
    { id: 'instagram', label: 'Instagram' },
    { id: 'facebook', label: 'Facebook' },
  ];
  /** The guide shown under a platform's row: the checklist before signing in, or how to fix what went wrong. */
  metaGuide = signal<{ platform: MetaPlatform; mode: 'checklist' } | { platform: MetaPlatform; mode: 'fix'; fix: FixCard } | null>(null);
  protected readonly checklist = CHECKLIST;
  /** How Instagram signs in on this server: with Instagram itself, or through the Facebook Page it is linked to (newer Meta apps). */
  readonly instagramVia = signal<'instagram' | 'facebook' | null>(null);
  /** The checklist and the "what Trendors can see" panel, for how this platform signs in here. */
  checklistFor(p: MetaPlatform) { return p === 'instagram' && this.instagramVia() === 'facebook' ? CHECKLIST_INSTAGRAM_VIA_PAGE : CHECKLIST[p]; }
  trustFor(p: MetaPlatform) { return p === 'instagram' && this.instagramVia() === 'facebook' ? TRUST_INSTAGRAM_VIA_PAGE : TRUST[p]; }
  private metaListener: ((event: MessageEvent) => void) | null = null;
  private metaPopupTimer: ReturnType<typeof setInterval> | null = null;

  user$ = this.store.select(selectCurrentUser);
  protected readonly displayName = userDisplayName;
  private messageListener: ((event: MessageEvent) => void) | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => { this.removeMessageListener(); this.stopMetaListening(); this.stopTiktokListening(); });
    void this.socialAccounts.tiktokReady?.().then((ok) => this.tiktokReady.set(!!ok)).catch(() => undefined);
    this.loadMetaConnections();
    void this.loadFollowerInfo();
  }

  async loadFollowerInfo(): Promise<void> {
    try { this.followerInfo.set(await this.socialAccounts.mine()); } catch { this.followerInfo.set([]); }
    try { this.claims.set(await this.socialAccounts.claims()); } catch { this.claims.set([]); }
  }

  /** Bio checks to show: the open ones, and recent decisions the creator should see. */
  /** Only each platform's latest check: an older rejected or replaced one is history, not something to act on. */
  openClaims() {
    const latest = new Map<string, AccountClaim>();
    for (const c of this.claims()) {
      if (c.kind !== 'add') continue;
      const had = latest.get(c.platform);
      if (!had || c.id > had.id) latest.set(c.platform, c);
    }
    return [...latest.values()].filter((c) => ['pending', 'submitted', 'rejected'].includes(c.status)).sort((a, b) => b.id - a.id);
  }
  /** Platforms that can still be added with a bio code (not on the profile already). */
  claimable() { return this.claimPlatforms.filter((p) => !this.followersOf(p.id)); }
  /** An X account added with a bio code counts as connected even though it was not signed in. */
  xViaBio() { return this.followersOf('twitter')?.via === 'bio'; }

  /** From a platform's row or its sign-in guide: open the bio-code form for that platform and bring it into view. */
  useBioCode(platform: ClaimPlatform) {
    this.metaGuide.set(null);
    const open = this.openClaims().find((c) => c.platform === platform && c.status !== 'rejected');
    if (!open) {
      this.claimPlatform = platform;
      this.claimHandle = '';
      this.claimOpen.set(true);
    }
    setTimeout(() => document.getElementById('bio-check')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 50);
  }

  openClaim() {
    const first = this.claimable()[0];
    if (first) this.claimPlatform = first.id;
    this.claimHandle = '';
    this.claimOpen.set(true);
  }

  async startClaim(): Promise<void> {
    if (this.claimBusy() || !this.claimHandle.trim()) return;
    this.claimBusy.set(true);
    try {
      const c = await this.socialAccounts.startClaim(this.claimPlatform, this.claimHandle.trim());
      this.claims.update((l) => [c, ...l.filter((x) => x.id !== c.id && !(x.platform === c.platform && ['pending', 'submitted'].includes(x.status)))]);
      this.claimOpen.set(false);
    } catch (e: any) {
      this.toast.show(e?.error?.message ?? 'Could not start the check.', 'error', 6000);
    } finally {
      this.claimBusy.set(false);
    }
  }

  async submitClaim(c: AccountClaim): Promise<void> {
    if (this.claimBusy()) return;
    this.claimBusy.set(true);
    try {
      const r = await this.socialAccounts.submitClaim(c.id);
      this.claims.update((l) => l.map((x) => (x.id === c.id ? r.claim : x)));
      if (r.approved) {
        this.toast.show(`@${c.handle} is added to your profile. You can remove the code from your bio now.`, 'success', 8000);
        await this.loadFollowerInfo();
      } else {
        this.toast.show('Thanks. Trendors will check your profile, usually within a day. Keep the code in your bio until then.', 'success', 8000);
      }
    } catch (e: any) {
      this.toast.show(e?.error?.message ?? 'Could not check the code. Try again.', 'error', 7000);
    } finally {
      this.claimBusy.set(false);
    }
  }

  async cancelClaim(c: AccountClaim): Promise<void> {
    try {
      await this.socialAccounts.cancelClaim(c.id);
      this.claims.update((l) => l.filter((x) => x.id !== c.id));
    } catch (e: any) {
      this.toast.show(e?.error?.message ?? 'Could not cancel.', 'error');
    }
  }

  copyCode(code: string) {
    try { void navigator.clipboard?.writeText(code); this.toast.show('Code copied.', 'success'); } catch { /* the code is on screen to type */ }
  }

  /** TikTok has no sign-in yet: its account is added with a bio code and removed here. */
  async removeBioAccount(platform: ClaimPlatform, label: string): Promise<void> {
    if (this.removing()) return;
    if (!window.confirm(`Remove your ${label} account? You will stop matching ${label} campaigns until you add it again.`)) return;
    this.removing.set(platform);
    try {
      await this.socialAccounts.removeBioAccount(platform);
      this.toast.show(`${label} account removed.`, 'success');
      await this.loadFollowerInfo();
    } catch (e: any) {
      this.toast.show(e?.error?.message ?? `Could not remove ${label}. Try again.`, 'error', 6000);
    } finally {
      this.removing.set(null);
    }
  }

  /** The creator's TikTok, however it was added. */
  tiktok() { return this.followersOf('tiktok'); }
  /** The TikTok profile picture. TikTok's links expire, so one that fails to load is hidden until a newer one arrives. */
  brokenImage = signal<string | null>(null);
  tiktokImage(): string | null {
    const src = this.tiktok()?.image ?? null;
    return src && src !== this.brokenImage() ? src : null;
  }

  /** "Connect" / "Reconnect" TikTok: sign in in a popup, opened inside the click so it is not blocked. */
  async connectTiktok(): Promise<void> {
    if (this.tiktokBusy()) return;
    const popup = window.open('', 'tiktokAuth', 'width=600,height=760');
    if (!popup) {
      this.toast.show('Allow pop-ups for this site to connect TikTok.', 'error');
      return;
    }
    this.tiktokBusy.set(true);
    try {
      const url = await this.socialAccounts.tiktokConnectUrl();
      // The popup reports back from the callback page, on the redirect URL's host (the API).
      let origin = '';
      try { origin = new URL(new URL(url).searchParams.get('redirect_uri') ?? '').origin; } catch { /* no origin: nothing is accepted */ }
      this.listenToTiktok(origin, popup);
      popup.location.href = url;
    } catch (e: any) {
      popup.close();
      this.tiktokBusy.set(false);
      this.toast.show(e?.error?.message ?? 'Could not start connecting TikTok.', 'error', 6000);
    }
  }

  /** Disconnect TikTok: a signed-in account is revoked at TikTok; a bio-code one is just removed. */
  async disconnectTiktok(): Promise<void> {
    const t = this.tiktok();
    if (!t) return;
    if (t.via === 'bio') return this.removeBioAccount('tiktok', 'TikTok');
    if (this.removing()) return;
    if (!window.confirm('Disconnect your TikTok account? You will stop matching TikTok campaigns until you connect it again.')) return;
    this.removing.set('tiktok');
    try {
      await this.socialAccounts.disconnectTiktok();
      this.toast.show('TikTok account disconnected.', 'success');
      await this.loadFollowerInfo();
    } catch (e: any) {
      this.toast.show(e?.error?.message ?? 'Could not disconnect TikTok. Try again.', 'error', 6000);
    } finally {
      this.removing.set(null);
    }
  }

  private listenToTiktok(origin: string, popup: Window): void {
    this.stopTiktokListening();
    this.tiktokListener = (event: MessageEvent) => {
      if (!origin || event.origin !== origin) return;
      const data = event.data;
      if (!data || typeof data.type !== 'string' || !data.type.startsWith('tiktok-')) return;
      this.stopTiktokListening();
      this.tiktokBusy.set(false);
      if (data.type === 'tiktok-connected') {
        this.toast.show(`TikTok account @${data.username} connected.`, 'success');
        void this.loadFollowerInfo();
      } else {
        this.toast.show(tiktokErrorText(data.reason, data.missing), 'error', 9000);
      }
    };
    window.addEventListener('message', this.tiktokListener);
    // Closed without finishing: stop waiting.
    this.tiktokTimer = setInterval(() => {
      if (popup.closed) { this.stopTiktokListening(); this.tiktokBusy.set(false); }
    }, 800);
  }

  private stopTiktokListening(): void {
    if (this.tiktokListener) { window.removeEventListener('message', this.tiktokListener); this.tiktokListener = null; }
    if (this.tiktokTimer) { clearInterval(this.tiktokTimer); this.tiktokTimer = null; }
  }

  /** Name of a bio-check platform, for the list of checks. */
  claimLabel(p: string) { return p === 'twitter' ? 'X' : p === 'instagram' ? 'Instagram' : p === 'tiktok' ? 'TikTok' : 'Facebook'; }

  /** Instagram/Facebook/TikTok added with a bio code: Trendors cannot read them, so the creator asks for a re-check. */
  async requestUpdate(platform: string): Promise<void> {
    if (this.refreshing()) return;
    this.refreshing.set(platform);
    try {
      await this.socialAccounts.requestUpdate(platform);
      this.toast.show('Asked. Trendors will look at your profile and update your followers, usually within a day.', 'success', 7000);
    } catch (e: any) {
      this.toast.show(e?.error?.message ?? 'Could not ask for an update.', 'error', 6000);
    } finally {
      this.refreshing.set(null);
    }
  }

  followersOf(platform: string): SocialAccount | null {
    const p = platform === 'x' ? 'twitter' : platform;
    return this.followerInfo().find((a) => a.platform === p) ?? null;
  }

  /** "Refresh followers": read the count again now (the server allows it once a day per account). */
  async refreshFollowers(platform: string): Promise<void> {
    if (this.refreshing()) return;
    this.refreshing.set(platform);
    try {
      const a = await this.socialAccounts.refresh(platform);
      this.followerInfo.update((list) => [...list.filter((x) => x.platform !== a.platform), a]);
      this.toast.show(`Followers updated: ${(a.followers ?? 0).toLocaleString('en-NG')}.`, 'success');
      this.loadMetaConnections();
    } catch (e: any) {
      this.toast.show(e?.error?.message ?? e?.message ?? 'Could not refresh followers. Try again later.', 'error', 6000);
    } finally {
      this.refreshing.set(null);
    }
  }

  /** "Refresh" is offered once the last read is a day old. */
  canRefresh(platform: string): boolean {
    const a = this.followersOf(platform);
    return !!a && !a.needsReconnect && (!a.canRefreshAt || new Date(a.canRefreshAt).getTime() <= Date.now());
  }

  metaConnection(platform: MetaPlatform): MetaConnection | null {
    return this.metaConnections()?.find((c) => c.platform === platform) ?? null;
  }

  loadMetaConnections(): void {
    this.users.metaConnections().subscribe({
      next: (res) => {
        this.metaConnections.set(res?.data ?? []);
        const via = (res as { instagramVia?: unknown } | null)?.instagramVia;
        this.instagramVia.set(via === 'instagram' || via === 'facebook' ? via : null);
      },
      error: () => this.metaConnections.set([]),
    });
  }

  /** Connect / Reconnect: show what to check (and what Trendors can see) before the sign-in opens. */
  startMeta(platform: MetaPlatform): void {
    if (this.metaBusy()) return;
    this.metaChoice.set(null);
    this.metaGuide.set({ platform, mode: 'checklist' });
  }

  /** "I'm ready" / "Try again": open the sign-in. Runs inside the click, so the popup is not blocked. */
  continueMeta(): void {
    const guide = this.metaGuide();
    if (!guide) return;
    this.metaGuide.set(null);
    this.openMeta(guide.platform);
  }

  closeMetaGuide(): void {
    this.metaGuide.set(null);
  }

  /** Not connecting now: the creator can still take part, with posts checked by a person. */
  skipMeta(): void {
    const guide = this.metaGuide();
    this.metaGuide.set(null);
    if (guide) this.toast.show(`No problem. To apply to ${this.metaLabel(guide.platform)} campaigns you need the account on your profile: sign in later, or add it with a bio code below.`, 'success', 8000);
  }

  /**
   * Instagram (Instagram Login) and Facebook (Facebook Login) sign in in a popup. The popup is opened at once, inside the click,
   * so the browser does not block it, and pointed at the login page when the API returns it.
   */
  openMeta(platform: MetaPlatform): void {
    if (this.metaBusy()) return;
    const popup = window.open('', 'metaAuth', 'width=600,height=720');
    if (!popup) {
      this.toast.show(`Allow pop-ups for this site to connect ${this.metaLabel(platform)}.`, 'error');
      return;
    }
    this.metaBusy.set(platform);
    this.metaChoice.set(null);
    this.users.metaConnectUrl(platform).subscribe({
      next: ({ url }) => {
        // The popup reports back from the callback page, which is on the redirect URL's host.
        let origin: string;
        try { origin = new URL(new URL(url).searchParams.get('redirect_uri') ?? '').origin; } catch { origin = ''; }
        this.listenToMeta(platform, origin, popup);
        popup.location.href = url;
      },
      error: (e: Error) => {
        popup.close();
        this.metaBusy.set(null);
        this.toast.show(e.message || `Could not start connecting ${this.metaLabel(platform)}.`, 'error', 6000);
      },
    });
  }

  /** The user picked one of several accounts their login shared. */
  chooseMeta(option: MetaConnectOption): void {
    const pending = this.metaChoice();
    if (!pending || this.metaBusy()) return;
    this.metaBusy.set(pending.platform);
    this.users.chooseMetaAccount(pending.choice, option.id).subscribe({
      next: () => {
        this.metaBusy.set(null);
        this.metaChoice.set(null);
        this.toast.show(`${this.metaLabel(pending.platform)} account connected.`, 'success');
        this.loadMetaConnections();
      },
      error: (e: Error) => {
        this.metaBusy.set(null);
        this.toast.show(e.message || 'Could not connect that account. Try again.', 'error', 6000);
      },
    });
  }

  cancelMetaChoice(): void {
    this.metaChoice.set(null);
  }

  disconnectMeta(platform: MetaPlatform): void {
    if (this.metaBusy()) return;
    const label = this.metaLabel(platform);
    if (!window.confirm(`Disconnect your ${label} account? You will stop matching ${label} campaigns until you reconnect.`)) return;
    this.metaBusy.set(platform);
    this.users.disconnectMeta(platform).subscribe({
      next: () => {
        this.metaBusy.set(null);
        this.toast.show(`${label} account disconnected.`, 'success');
        this.loadMetaConnections();
      },
      error: (e: Error) => {
        this.metaBusy.set(null);
        this.toast.show(e.message || `Could not disconnect ${label}. Try again.`, 'error', 6000);
      },
    });
  }

  metaLabel(platform: MetaPlatform): string {
    return platform === 'instagram' ? 'Instagram' : 'Facebook';
  }

  private listenToMeta(platform: MetaPlatform, origin: string, popup: Window): void {
    this.stopMetaListening();
    this.metaListener = (event: MessageEvent) => {
      if (!origin || event.origin !== origin) return;
      const data = event.data;
      if (!data || typeof data.type !== 'string' || !data.type.startsWith('meta-')) return;
      this.stopMetaListening();
      this.metaBusy.set(null);
      if (data.type === 'meta-connected') {
        const name = platform === 'instagram' ? `@${data.username}` : data.username;
        this.toast.show(`${this.metaLabel(platform)} account ${name} connected.`, 'success');
        this.loadMetaConnections();
      } else if (data.type === 'meta-choose' && Array.isArray(data.options) && typeof data.choice === 'string') {
        this.metaChoice.set({ platform, options: data.options, choice: data.choice });
      } else {
        const fix = fixFor(platform, data.reason, data.missing, this.instagramVia());
        this.metaGuide.set(fix ? { platform, mode: 'fix', fix } : null);
      }
    };
    window.addEventListener('message', this.metaListener);
    // Closed without finishing: stop waiting.
    this.metaPopupTimer = setInterval(() => {
      if (popup.closed) {
        this.stopMetaListening();
        this.metaBusy.set(null);
      }
    }, 800);
  }

  private stopMetaListening(): void {
    if (this.metaListener) {
      window.removeEventListener('message', this.metaListener);
      this.metaListener = null;
    }
    if (this.metaPopupTimer) {
      clearInterval(this.metaPopupTimer);
      this.metaPopupTimer = null;
    }
  }

  /** Twitter/X OAuth runs in a popup on the API; it posts back when linked. */
  openTwitter(): void {
    let user: any = null;
    this.user$.pipe(take(1)).subscribe((u) => (user = u));
    const trendorsId = user?.trendors_id;
    if (!trendorsId) {
      this.toast.show('Please log in again to connect your account.', 'error');
      return;
    }

    const oauthBase = environment.oauthApiUrl || environment.apiUrl;
    const apiOrigin = new URL(oauthBase).origin;
    const popup = window.open(
      `${oauthBase}/user/twitter?${new URLSearchParams({ trendors_id: String(trendorsId) })}`,
      'twitterAuth',
      'width=500,height=600',
    );
    if (!popup) {
      this.toast.show('Allow pop-ups for this site to connect X.', 'error');
      return;
    }

    this.removeMessageListener();
    this.messageListener = (event: MessageEvent) => {
      if (event.origin !== apiOrigin) return;
      if (event.data?.type === 'twitter-error') {
        this.removeMessageListener();
        this.toast.show(this.twitterErrorText(event.data?.reason), 'error', 6000);
        return;
      }
      if (event.data?.type !== 'twitter-connected') return;
      this.removeMessageListener();
      this.toast.show('X account connected.', 'success');
      if (typeof user?.id === 'number') {
        this.store.dispatch(UserAction.loadCurrentUser({ userId: user.id }));
      }
    };
    window.addEventListener('message', this.messageListener);
  }

  /** Unlink X. Without it the creator stops matching X campaigns, so ask first. */
  disconnectTwitter(userId: unknown): void {
    if (typeof userId !== 'number' || this.disconnecting()) return;
    if (!window.confirm('Disconnect your X account? You will stop matching X campaigns until you reconnect.')) return;
    this.disconnecting.set(true);
    this.users.disconnectTwitter().subscribe({
      next: () => {
        this.disconnecting.set(false);
        this.toast.show('X account disconnected.', 'success');
        this.store.dispatch(UserAction.loadCurrentUser({ userId }));
      },
      error: (e: Error) => {
        this.disconnecting.set(false);
        this.toast.show(e.message || 'Could not disconnect X. Try again.', 'error', 6000);
      },
    });
  }

  private twitterErrorText(reason: unknown): string {
    switch (reason) {
      case 'missing_session': return 'Could not link X: your session was lost during sign-in. Open the app and the API on the same host (localhost or 127.0.0.1) and try again.';
      case 'access_denied': return 'X sign-in was cancelled.';
      case 'save_failed': return 'X sign-in worked but we could not save it. Please try again.';
      default: return 'Could not connect X. Please try again.';
    }
  }

  private removeMessageListener(): void {
    if (this.messageListener) {
      window.removeEventListener('message', this.messageListener);
      this.messageListener = null;
    }
  }
}

/** What went wrong with TikTok sign-in, in the creator's words. */
export function tiktokErrorText(reason: unknown, missing?: unknown): string {
  switch (reason) {
    case 'cancelled': return 'TikTok sign-in was cancelled.';
    case 'permissions_missing': {
      const n = Array.isArray(missing) ? missing.length : 0;
      return `TikTok did not share everything Trendors needs${n ? ` (${n} permission${n > 1 ? 's' : ''} unticked)` : ''}. Connect again and leave every box ticked: Trendors uses them to read your follower count and your campaign videos' views, never to post.`;
    }
    case 'connected_to_another_user': return 'This TikTok account is already on another Trendors profile. If it is yours, contact support.';
    case 'no_username': return 'TikTok did not share your username. Connect again and allow your profile info.';
    case 'invalid_state': return 'That sign-in took too long or came from another tab. Try connecting again.';
    default: return 'Could not connect TikTok. Try again, or add it with a bio code.';
  }
}

