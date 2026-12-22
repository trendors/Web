import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideTestDefaults } from '../../../core/testing/test-providers';
import { SocialVerify } from './social-verify';
import { UserService } from '../../../core/services/users/user.service';
import { SocialAccountsService } from '../../../core/services/creator/social-accounts.service';
import { ToastService } from '../../../components/toast/toast.service';

const claim = (over: any = {}) => ({
  id: 4, kind: 'add', platform: 'instagram', handle: 'ada.eats', code: 'TRD-4F7KQ', status: 'pending', where: 'your Instagram bio (Edit profile → Bio)',
  profileUrl: 'https://www.instagram.com/ada.eats/', followers: null, reason: null, expiresAt: '2026-12-05T10:00:00Z', submittedAt: null, decidedAt: null, ...over,
});

describe('SocialVerify: adding an account with a bio code', () => {
  const setup = async (opts: { claims?: any[]; accounts?: any[]; tiktokReady?: boolean } = {}) => {
    const api = {
      mine: vi.fn(async () => opts.accounts ?? []),
      claims: vi.fn(async () => opts.claims ?? []),
      startClaim: vi.fn(async (platform: string, handle: string) => claim({ platform, handle })),
      submitClaim: vi.fn(async () => ({ claim: claim({ status: 'submitted' }), approved: false })),
      cancelClaim: vi.fn(async () => undefined),
      requestUpdate: vi.fn(async () => claim({ kind: 'update', status: 'submitted' })),
      refresh: vi.fn(),
      removeBioAccount: vi.fn(async () => undefined),
      tiktokReady: vi.fn(async () => !!(opts as any).tiktokReady),
      tiktokConnectUrl: vi.fn(async () => 'https://www.tiktok.com/v2/auth/authorize/?redirect_uri=' + encodeURIComponent('https://api.example/user/tiktok/callback')),
      disconnectTiktok: vi.fn(async () => undefined),
    };
    const toast = { show: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SocialVerify],
      providers: [...provideTestDefaults(), { provide: SocialAccountsService, useValue: api }, { provide: ToastService, useValue: toast },
        { provide: UserService, useValue: { metaConnections: () => of({ data: (opts.accounts ?? []).filter((a: any) => a.platform !== 'twitter').map((a: any) => ({ platform: a.platform, username: a.handle, image: null, followers: a.followers, needs_reconnect: false, via: a.via })) }) } }],
    });
    const f = TestBed.createComponent(SocialVerify);
    await f.whenStable(); await new Promise((r) => setTimeout(r, 0)); f.detectChanges();
    const text = () => (f.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
    return { f, c: f.componentInstance, api, toast, el: f.nativeElement as HTMLElement, text };
  };

  it('always says what Trendors can and cannot do, and that it never asks for codes by message', async () => {
    const { text } = await setup();
    expect(text()).toContain('can never post for you, read your messages or see your password');
    expect(text()).toContain('Trendors will never message you asking for a code or password');
  });

  it('gives a code and says exactly where it goes', async () => {
    const { f, c, api, el, text } = await setup();
    c.openClaim();
    c.claimPlatform = 'instagram';
    c.claimHandle = '@ada.eats';
    await c.startClaim();
    f.detectChanges();
    expect(api.startClaim).toHaveBeenCalledWith('instagram', '@ada.eats');
    expect(el.querySelector('.bio-code')!.textContent).toBe('TRD-4F7KQ');
    expect(text()).toContain('Add it anywhere in your Instagram bio (Edit profile → Bio) and save.');
  });

  it('Facebook: says it must be a Page, not a personal profile, before the code is given', async () => {
    const { f, c, text } = await setup();
    c.useBioCode('facebook');
    f.detectChanges();
    expect(text()).toContain('Facebook Pages only, not personal profiles.');
  });

  it('Facebook: with the code, says to put it on the Page and shows the code large', async () => {
    const after = await setup({ claims: [claim({ platform: 'facebook', handle: 'adaeatsng', where: "your Facebook Page's intro (Page → Edit → Intro or About)" })] });
    expect(after.text()).toContain('Put it on the Page, not on your personal profile.');
    expect(after.text()).toContain('Open your Page');
    expect(after.el.querySelector('.bio-code--big')!.textContent).toBe('TRD-4F7KQ');
  });

  it('shows only the latest check per platform, not every old rejection', async () => {
    const { c, el } = await setup({ claims: [
      claim({ id: 9, platform: 'facebook', status: 'rejected', reason: 'Third try' }),
      claim({ id: 7, platform: 'facebook', status: 'rejected', reason: 'Second try' }),
      claim({ id: 5, platform: 'facebook', status: 'rejected', reason: 'First try' }),
      claim({ id: 4, platform: 'instagram', status: 'pending' }),
    ] });
    expect(c.openClaims().map((x) => x.id)).toEqual([9, 4]);
    expect(el.querySelectorAll('.bio-claim').length).toBe(2);
  });

  it('after "I\'ve added the code" it waits for Trendors to check', async () => {
    const { f, c, api, toast, text } = await setup({ claims: [claim()] });
    await c.submitClaim(c.openClaims()[0]);
    f.detectChanges();
    expect(api.submitClaim).toHaveBeenCalledWith(4);
    expect(text()).toContain('Being checked');
    expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('Keep the code in your bio until then'), 'success', 8000);
  });

  it('shows why a check was not approved, and lets them try again', async () => {
    const { text } = await setup({ claims: [claim({ status: 'rejected', reason: 'The code was not in the bio when we looked.' })] });
    expect(text()).toContain('Not approved');
    expect(text()).toContain('The code was not in the bio when we looked.');
    expect(text()).toContain('Try again');
  });

  it('an account added this way is marked, and asks Trendors for follower updates instead of reading them', async () => {
    const { c, api, text } = await setup({ accounts: [{ platform: 'instagram', handle: 'ada.eats', followers: 800, updatedAgo: 'today', updatedAt: new Date().toISOString(), canRefreshAt: null, needsReconnect: false, via: 'bio' }] });
    expect(text()).toContain('Added with bio code');
    expect(text()).toContain('Ask for an update');
    await c.requestUpdate('instagram');
    expect(api.requestUpdate).toHaveBeenCalledWith('instagram');
    expect(c.claimable().map((p) => p.id)).toEqual(['twitter', 'facebook', 'tiktok']);
  });

  it('the Instagram sign-in guide offers the bio code instead of sign-in, and opens the form for Instagram', async () => {
    const { f, c, el } = await setup();
    c.startMeta('instagram');
    f.detectChanges();
    const btn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Use a bio code instead')) as HTMLButtonElement;
    expect(btn).toBeDefined();
    expect(el.querySelector('.meta-guide .bio-wait, .bio-wait')!.textContent).toContain('it takes longer: usually within a day');
    expect(el.textContent).not.toContain('Submit posts manually');
    btn.click();
    f.detectChanges();
    expect(c.metaGuide()).toBeNull();
    expect(c.claimOpen()).toBe(true);
    expect(c.claimPlatform).toBe('instagram');
    expect(el.querySelector('#bio-check input[name="claimHandle"]')).not.toBeNull();
  });

  it('every platform that is not connected offers a "Bio code" button next to Connect', async () => {
    const { el } = await setup();
    expect(Array.from(el.querySelectorAll('.bio-link')).map((b) => b.textContent!.trim())).toEqual(['Bio code', 'Bio code', 'Bio code', 'Bio code']);
  });

  describe('TikTok (no sign-in yet: bio code only)', () => {
    const tiktokRow = (el: HTMLElement) => el.querySelector('.tiktok-icon')!.closest('.platform-item') as HTMLElement;

    it('offers a bio code instead of a disabled Connect', async () => {
      const { f, c, el } = await setup();
      const row = tiktokRow(el);
      expect(row.textContent).toContain('Not Connected');
      expect(row.textContent).not.toContain('Coming soon');
      (row.querySelector('.btn-bio') as HTMLButtonElement).click();
      f.detectChanges();
      expect(c.claimOpen()).toBe(true);
      expect(c.claimPlatform).toBe('tiktok');
      expect(c.claimPlatforms.map((p) => p.id)).toContain('tiktok');
    });

    it('shows a TikTok check by name', async () => {
      const { text } = await setup({ claims: [claim({ platform: 'tiktok', handle: 'ada.eats', where: 'your TikTok bio (Profile → Edit profile → Bio)' })] });
      expect(text()).toContain('TikTok · @ada.eats');
      expect(text()).toContain('your TikTok bio (Profile → Edit profile → Bio)');
    });

    it('once added: connected, with followers, "Ask for an update", and Disconnect removes it', async () => {
      const { f, api, el } = await setup({ accounts: [{ platform: 'tiktok', handle: 'ada.eats', followers: 8200, updatedAgo: 'today', updatedAt: '2026-11-28T10:00:00Z', canRefreshAt: null, needsReconnect: false, via: 'bio' }] });
      const row = tiktokRow(el);
      const t = row.textContent!.replace(/\s+/g, ' ');
      expect(t).toContain('Connected');
      expect(t).toContain('Added with bio code');
      expect(t).toContain('@ada.eats · 8,200 followers');
      expect(t).toContain('Ask for an update');
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      const btn = [...row.querySelectorAll('button')].find((b) => b.textContent!.includes('Disconnect')) as HTMLButtonElement;
      btn.click();
      await new Promise((r) => setTimeout(r, 0)); f.detectChanges();
      expect(api.removeBioAccount).toHaveBeenCalledWith('tiktok');
      expect(api.mine).toHaveBeenCalledTimes(2);
    });
  });

  describe('TikTok sign-in', () => {
    const tiktokRow = (el: HTMLElement) => el.querySelector('.tiktok-icon')!.closest('.platform-item') as HTMLElement;
    const buttons = (row: HTMLElement) => [...row.querySelectorAll('button')].map((b) => b.textContent!.trim());

    it('without TikTok keys on the server: only the bio code is offered', async () => {
      const { el } = await setup();
      expect(buttons(tiktokRow(el))).toEqual(['Bio code']);
    });

    it('with sign-in set up: Connect and Bio code, and what TikTok shares', async () => {
      const { el, text } = await setup({ tiktokReady: true });
      expect(buttons(tiktokRow(el))).toEqual(['Connect', 'Bio code']);
      expect(text()).toContain('It can never post, read your messages or see your password.');
    });

    it('Connect opens the sign-in popup and accepts the answer only from the API', async () => {
      const popup: any = { closed: false, close: vi.fn(), location: { href: '' } };
      vi.spyOn(window, 'open').mockReturnValue(popup);
      const { f, c, api, toast } = await setup({ tiktokReady: true });
      await c.connectTiktok();
      expect(popup.location.href).toContain('tiktok.com/v2/auth/authorize');
      window.dispatchEvent(new MessageEvent('message', { origin: 'https://evil.example', data: { type: 'tiktok-connected', username: 'x' } }));
      expect(c.tiktokBusy()).toBe(true);
      window.dispatchEvent(new MessageEvent('message', { origin: 'https://api.example', data: { type: 'tiktok-connected', username: 'ada.eats' } }));
      await new Promise((r) => setTimeout(r, 0)); f.detectChanges();
      expect(c.tiktokBusy()).toBe(false);
      expect(toast.show).toHaveBeenCalledWith('TikTok account @ada.eats connected.', 'success');
      expect(api.mine).toHaveBeenCalledTimes(2);
    });

    it('shows the TikTok picture, name, username and followers, and hides a picture that no longer loads', async () => {
      const { f, el } = await setup({ tiktokReady: true, accounts: [{ platform: 'tiktok', handle: 'ada.eats', displayName: 'Ada Eats', image: 'https://img.example/a.jpg', followers: 4200, updatedAgo: 'today', updatedAt: null, canRefreshAt: null, needsReconnect: false, via: 'login' }] });
      const row = tiktokRow(el);
      expect(row.querySelector('img')!.getAttribute('src')).toBe('https://img.example/a.jpg');
      expect(row.querySelector('.platform-name')!.textContent).toBe('Ada Eats');
      expect(row.querySelector('.platform-handle')!.textContent).toContain('@ada.eats');
      expect(row.querySelector('.platform-handle')!.textContent).toContain('4,200 followers');
      row.querySelector('img')!.dispatchEvent(new Event('error'));
      f.detectChanges();
      expect(row.querySelector('img')).toBeNull();
    });

    it('explains a failed sign-in', async () => {
      const { tiktokErrorText } = await import('./social-verify');
      expect(tiktokErrorText('permissions_missing', ['user.info.stats'])).toMatch(/1 permission unticked/);
      expect(tiktokErrorText('connected_to_another_user')).toMatch(/another Trendors profile/);
    });

    it('a signed-in TikTok: Disconnect revokes it; a bio-code one can switch to signing in', async () => {
      const acct = (via: string) => ({ platform: 'tiktok', handle: 'ada.eats', followers: 4200, updatedAgo: 'today', updatedAt: null, canRefreshAt: null, needsReconnect: false, via });
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      const s1 = await setup({ tiktokReady: true, accounts: [acct('login')] });
      expect(buttons(tiktokRow(s1.el))).toEqual(['Refresh', 'Disconnect']);
      await s1.c.disconnectTiktok();
      expect(s1.api.disconnectTiktok).toHaveBeenCalled();
      expect(s1.api.removeBioAccount).not.toHaveBeenCalled();
      TestBed.resetTestingModule();
      const s2 = await setup({ tiktokReady: true, accounts: [acct('bio')] });
      expect(buttons(tiktokRow(s2.el))).toEqual(['Ask for an update', 'Sign in instead', 'Disconnect']);
    });
  });
});
