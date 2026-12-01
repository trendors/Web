import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideTestDefaults } from '../../../core/testing/test-providers';
import { SocialVerify } from './social-verify';
import { UserService } from '../../../core/services/users/user.service';
import { SocialAccountsService } from '../../../core/services/creator/social-accounts.service';
import { ToastService } from '../../../components/toast/toast.service';

describe('SocialVerify: follower counts', () => {
  const inAnHour = new Date(Date.now() + 3_600_000).toISOString();
  const setup = async () => {
    const accounts = {
      mine: vi.fn(async () => [
        { platform: 'instagram', handle: 'ada', followers: 5000, updatedAt: '2026-11-20T00:00:00Z', updatedAgo: '8 days ago', canRefreshAt: null, needsReconnect: false },
        { platform: 'facebook', handle: 'Ada Page', followers: 300, updatedAt: new Date().toISOString(), updatedAgo: 'today', canRefreshAt: inAnHour, needsReconnect: false },
      ]),
      refresh: vi.fn(async (p: string) => ({ platform: p, handle: 'ada', followers: 7000, updatedAt: new Date().toISOString(), updatedAgo: 'today', canRefreshAt: inAnHour, needsReconnect: false })),
    };
    const toast = { show: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SocialVerify],
      providers: [...provideTestDefaults(), { provide: SocialAccountsService, useValue: accounts }, { provide: ToastService, useValue: toast },
        { provide: UserService, useValue: { metaConnections: () => of({ data: [{ platform: 'instagram', username: 'ada', image: null, followers: 5000, needs_reconnect: false }, { platform: 'facebook', username: 'Ada Page', image: null, followers: 300, needs_reconnect: false }] }) } }],
    });
    const f = TestBed.createComponent(SocialVerify);
    await f.whenStable(); await new Promise((r) => setTimeout(r, 0)); f.detectChanges();
    return { f, c: f.componentInstance, accounts, toast, el: f.nativeElement as HTMLElement };
  };

  it('says when each count was read, and offers Refresh only once a day', async () => {
    const { el } = await setup();
    const fresh = Array.from(el.querySelectorAll('.platform-fresh')).map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(fresh[0]).toBe('Followers updated 8 days ago · Refresh');
    expect(fresh[1]).toMatch(/^Followers updated today · refresh again /);
  });

  it('Refresh reads the count again and shows it', async () => {
    const { f, c, accounts, toast } = await setup();
    await c.refreshFollowers('instagram');
    f.detectChanges();
    expect(accounts.refresh).toHaveBeenCalledWith('instagram');
    expect(c.followersOf('instagram')!.followers).toBe(7000);
    expect(c.canRefresh('instagram')).toBe(false);
    expect(toast.show).toHaveBeenCalledWith('Followers updated: 7,000.', 'success');
  });

  it("shows the server's reason when a refresh is refused", async () => {
    const { c, accounts, toast } = await setup();
    accounts.refresh.mockRejectedValueOnce({ error: { message: 'Followers were updated today. You can refresh again after 29 Nov, 3:30 am.' } });
    await c.refreshFollowers('instagram');
    expect(toast.show).toHaveBeenCalledWith('Followers were updated today. You can refresh again after 29 Nov, 3:30 am.', 'error', 6000);
  });
});
