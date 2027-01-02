import { provideTestDefaults } from '../../../core/testing/test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
import { HttpTestingController } from '@angular/common/http/testing';
import { UserService } from '../../../core/services/users/user.service';
import { SocialVerify } from './social-verify';

describe('SocialVerify', () => {
  let component: SocialVerify;
  let fixture: ComponentFixture<SocialVerify>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SocialVerify],
      providers: [
        ...provideTestDefaults(),
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(SocialVerify);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not call the API when the user declines the confirmation', () => {
    const svc = TestBed.inject(UserService);
    const spy = vi.spyOn(svc, 'disconnectTwitter');
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    component.disconnectTwitter(10);
    expect(spy).not.toHaveBeenCalled();
  });

  it('disconnects after confirmation and reloads the user', () => {
    const svc = TestBed.inject(UserService);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const spy = vi.spyOn(svc, 'disconnectTwitter').mockReturnValue(of({ error: false, message: 'ok' }));
    component.disconnectTwitter(10);
    expect(spy).toHaveBeenCalled();
    expect(component.disconnecting()).toBe(false);
  });

  describe('Instagram and Facebook', () => {
    afterEach(() => vi.restoreAllMocks());

    const fakePopup = () => ({ closed: false, close: vi.fn(), location: { href: '' } }) as any;
    const loginUrl = 'https://www.facebook.com/v24.0/dialog/oauth?redirect_uri=' + encodeURIComponent('https://tunnel.example/user/meta/callback');
    const send = (data: any, origin = 'https://tunnel.example') => window.dispatchEvent(new MessageEvent('message', { data, origin }));

    it('loads the connections on start and shows them', () => {
      TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/user/meta/connections'))
        .flush({ error: false, message: 'ok', data: [{ platform: 'instagram', username: 'sayil', image: null, followers: 1200, needs_reconnect: false }] });
      fixture.detectChanges();
      expect(component.metaConnection('instagram')?.username).toBe('sayil');
      expect(component.metaConnection('facebook')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('@sayil');
    });

    it('opens the popup at once, then sends it to the login page and reloads when connected', () => {
      const popup = fakePopup();
      vi.spyOn(window, 'open').mockReturnValue(popup);
      const svc = TestBed.inject(UserService);
      vi.spyOn(svc, 'metaConnectUrl').mockReturnValue(of({ url: loginUrl }));
      const reload = vi.spyOn(component, 'loadMetaConnections');
      component.openMeta('instagram');
      expect(popup.location.href).toBe(loginUrl);
      expect(component.metaBusy()).toBe('instagram');
      send({ type: 'meta-connected', platform: 'instagram', username: 'sayil' }, 'https://evil.example');
      expect(component.metaBusy()).toBe('instagram'); // other origins are ignored
      send({ type: 'meta-connected', platform: 'instagram', username: 'sayil' });
      expect(component.metaBusy()).toBeNull();
      expect(reload).toHaveBeenCalled();
    });

    it('shows the picker when several accounts are offered, and connects the chosen one', () => {
      vi.spyOn(window, 'open').mockReturnValue(fakePopup());
      const svc = TestBed.inject(UserService);
      vi.spyOn(svc, 'metaConnectUrl').mockReturnValue(of({ url: loginUrl }));
      const choose = vi.spyOn(svc, 'chooseMetaAccount').mockReturnValue(of({ error: false, message: 'ok' }));
      component.openMeta('facebook');
      const options = [{ id: 'p1', name: 'One', username: null, image: null, followers: 5 }, { id: 'p2', name: 'Two', username: null, image: null, followers: null }];
      send({ type: 'meta-choose', platform: 'facebook', options, choice: 'sealed' });
      expect(component.metaChoice()?.options).toHaveLength(2);
      component.chooseMeta(options[1]);
      expect(choose).toHaveBeenCalledWith('sealed', 'p2');
      expect(component.metaChoice()).toBeNull();
    });

    it('when the server connects Instagram through Facebook, the checklist asks for the linked Page and names Facebook', () => {
      TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/user/meta/connections'))
        .flush({ error: false, message: 'ok', data: [], instagramVia: 'facebook' });
      component.startMeta('instagram');
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('My Instagram is linked to a Facebook Page I manage');
      expect(text).toContain('check these 3 things');
      expect(fixture.nativeElement.querySelector('.meta-trust').textContent).toContain("Facebook's own page");
    });

    it('offers "Sign in instead" on an Instagram or Facebook account added with a bio code, and says why', () => {
      TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/user/meta/connections'))
        .flush({ error: false, message: 'ok', data: [{ platform: 'facebook', username: '61596877649602', image: null, followers: 201, needs_reconnect: false, via: 'bio' }, { platform: 'instagram', username: 'ada', image: null, followers: 900, needs_reconnect: false, via: 'login' }] });
      fixture.detectChanges();
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
      const signIn = buttons.filter((b) => b.textContent?.trim() === 'Sign in instead');
      expect(signIn.length).toBe(1); // Facebook only: Instagram is already signed in
      expect(fixture.nativeElement.textContent).toContain('Added with a bio code, so our team checks your posts and reads their numbers by hand, and your pay waits until they do.');
      signIn[0].click();
      fixture.detectChanges();
      expect(component.metaGuide()).toEqual({ platform: 'facebook', mode: 'checklist' });
    });

    it('shows the checklist and trust panel before opening the sign-in', () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(fakePopup());
      vi.spyOn(TestBed.inject(UserService), 'metaConnectUrl').mockReturnValue(of({ url: loginUrl }));
      component.startMeta('instagram');
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('Professional account');
      expect(text).toContain('Post, comment or send messages as you');
      expect(text).toContain('continue with Instagram');
      expect(text).not.toContain('Facebook Page');
      expect(open).not.toHaveBeenCalled();
      component.continueMeta();
      expect(open).toHaveBeenCalled();
      expect(component.metaGuide()).toBeNull();
    });

    it.each(['instagram', 'facebook'] as const)('labels what Trendors can and can never do on %s', (platform) => {
      component.startMeta(platform);
      fixture.detectChanges();
      const labels = [...fixture.nativeElement.querySelectorAll('.meta-trust-label')].map((e: HTMLElement) => e.textContent?.trim());
      expect(labels).toEqual(['Trendors can see', 'Trendors can never']);
      expect(fixture.nativeElement.querySelector('.meta-trust').textContent).toContain(platform === 'instagram' ? "Instagram's own page" : "Facebook's own page");
    });

    it('keeps the trust panel on a fix card, since Try again opens the sign-in', () => {
      vi.spyOn(window, 'open').mockReturnValue(fakePopup());
      vi.spyOn(TestBed.inject(UserService), 'metaConnectUrl').mockReturnValue(of({ url: loginUrl }));
      component.openMeta('instagram');
      send({ type: 'meta-error', platform: 'instagram', reason: 'not_professional' });
      fixture.detectChanges();
      const labels = [...fixture.nativeElement.querySelectorAll('.meta-trust-label')].map((e: HTMLElement) => e.textContent?.trim());
      expect(labels).toEqual(['Trendors can see', 'Trendors can never']);
    });

    it('opens Instagram Login and accepts the reply from the callback host', () => {
      const popup = fakePopup();
      vi.spyOn(window, 'open').mockReturnValue(popup);
      const igUrl = 'https://www.instagram.com/oauth/authorize?client_id=1&redirect_uri=' + encodeURIComponent('https://tunnel.example/user/meta/callback');
      vi.spyOn(TestBed.inject(UserService), 'metaConnectUrl').mockReturnValue(of({ url: igUrl }));
      component.openMeta('instagram');
      expect(popup.location.href).toBe(igUrl);
      send({ type: 'meta-error', platform: 'instagram', reason: 'not_professional' }, 'https://evil.example');
      expect(component.metaGuide()).toBeNull();
      send({ type: 'meta-error', platform: 'instagram', reason: 'not_professional' });
      expect(component.metaGuide()).toMatchObject({ platform: 'instagram', mode: 'fix', fix: { title: 'Your Instagram is a personal account' } });
    });

    it('turns an error into a fix card in plain words, and Try again reopens the sign-in', () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(fakePopup());
      vi.spyOn(TestBed.inject(UserService), 'metaConnectUrl').mockReturnValue(of({ url: loginUrl }));
      component.openMeta('facebook');
      send({ type: 'meta-error', platform: 'facebook', reason: 'permissions_missing', missing: ['pages_read_user_content'] });
      const g: any = component.metaGuide();
      expect(g.mode).toBe('fix');
      expect(g.fix.why).toContain('likes and comments');
      component.continueMeta();
      expect(open).toHaveBeenCalledTimes(2);
    });

    it('shows nothing when the person cancelled the sign-in', () => {
      vi.spyOn(window, 'open').mockReturnValue(fakePopup());
      vi.spyOn(TestBed.inject(UserService), 'metaConnectUrl').mockReturnValue(of({ url: loginUrl }));
      component.openMeta('instagram');
      send({ type: 'meta-error', platform: 'instagram', reason: 'cancelled' });
      expect(component.metaGuide()).toBeNull();
    });

    it('lets the creator skip, and says honestly that applying needs the account (sign in or bio code)', () => {
      const toast = vi.spyOn((component as any).toast, 'show');
      component.startMeta('instagram');
      component.skipMeta();
      expect(component.metaGuide()).toBeNull();
      expect(toast).toHaveBeenCalledWith('No problem. To apply to Instagram campaigns you need the account on your profile: sign in later, or add it with a bio code below.', 'success', 8000);
    });

    it('closes the popup and stops when the login URL cannot be had', () => {
      const popup = fakePopup();
      vi.spyOn(window, 'open').mockReturnValue(popup);
      vi.spyOn(TestBed.inject(UserService), 'metaConnectUrl').mockReturnValue(throwError(() => new Error('not configured')));
      component.openMeta('instagram');
      expect(popup.close).toHaveBeenCalled();
      expect(component.metaBusy()).toBeNull();
    });

    it('disconnects only after confirmation', () => {
      const svc = TestBed.inject(UserService);
      const spy = vi.spyOn(svc, 'disconnectMeta').mockReturnValue(of({ error: false, message: 'ok' }));
      vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
      component.disconnectMeta('facebook');
      expect(spy).not.toHaveBeenCalled();
      component.disconnectMeta('facebook');
      expect(spy).toHaveBeenCalledWith('facebook');
    });
  });
});
