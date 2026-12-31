import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { NichesService } from '../../../core/services/creator/niches.service';
import { CreatorHome } from '../../../core/models/package/package.model';
import { CreatorHomePage } from './creator-home';

const need = (i: number, kind: 'offer' | 'draft' = 'draft') => ({ key: `n${i}`, kind, collaborationId: 40 + i, campaign: `Campaign ${i}`, label: kind === 'offer' ? 'Answer this offer' : `Task ${i}`, dueAt: '2026-12-20T00:00:00Z', overdue: i === 2 });
const home: CreatorHome = {
  needsYou: [need(1, 'offer'), need(2), need(3), need(4)],
  money: { waiting: 7500, toEarn: 4000, withdrawable: 7000, paidSoFar: 12000, nextCheck: '2026-12-18T09:00:00Z' },
  accounts: [
    { platform: 'instagram', handle: 'ada', followers: 3200, usualViews: 900, recentVideos: 10, signedIn: true, reconnect: false },
    { platform: 'tiktok', handle: 'ada.t', followers: 400, usualViews: null, recentVideos: null, signedIn: true, reconnect: true },
    { platform: 'twitter', handle: 'ada_x', followers: null, usualViews: null, recentVideos: null, signedIn: false, reconnect: false },
  ],
  notConnected: [{ platform: 'facebook', name: 'Facebook' }],
  record: { finished: 2, postsDelivered: 3, viewsDelivered: 15000, onTime: 67, submitted: 3 },
};

describe('CreatorHomePage', () => {
  const setup = async (data: CreatorHome | Error = home, niches: string[] | Error = ['Beauty']) => {
    const api = { creatorHome: vi.fn(async () => { if (data instanceof Error) throw data; return data; }) };
    const nichesApi = { load: vi.fn(async () => { if (niches instanceof Error) throw niches; return { niches, pendingFrom: null }; }) };
    TestBed.configureTestingModule({ imports: [CreatorHomePage], providers: [provideRouter([]), { provide: PackageCampaignService, useValue: api }, { provide: NichesService, useValue: nichesApi }] });
    const f = TestBed.createComponent(CreatorHomePage);
    f.detectChanges();
    await f.componentInstance.load();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    return { el, api, text: () => (el.textContent ?? '').replace(/\s+/g, ' ') };
  };

  it('shows the first 3 to-dos, offers going to Requests and tasks to the work, then a link to the rest', async () => {
    const { el, text } = await setup();
    const rows = Array.from(el.querySelectorAll('section:first-of-type a.bh-row')) as HTMLAnchorElement[];
    expect(rows).toHaveLength(3);
    expect(rows[0].getAttribute('href')).toBe('/home/opportunities?tab=requests');
    expect(rows[1].getAttribute('href')).toBe('/home/collaboration/42?as=creator');
    expect(rows[1].textContent).toContain('Overdue');
    expect(text()).toContain('See all 4 in My work');
  });

  it('splits money into what can be withdrawn, what is waiting, what is still to earn, and what was paid', async () => {
    const { el, text } = await setup();
    expect(text()).toContain('Ready to withdraw₦7,000');
    expect(text()).toContain('Earned, waiting₦7,500');
    expect(text()).toContain('Still to earn₦4,000');
    expect(text()).toContain('Paid so far₦12,000');
    expect(el.querySelector('.ch-tile__action')?.getAttribute('href')).toBe('/home/profile?tab=wallet');
  });

  it('lists accounts with their numbers, flags a broken sign-in and a bio-code account, and nudges to connect the rest', async () => {
    const { text } = await setup();
    expect(text()).toContain('Instagram · @ada');
    expect(text()).toContain('3.2k followers · usually 900 views');
    expect(text()).toContain('Reconnect');
    expect(text()).toContain('Added with a code');
    expect(text()).toContain('Numbers not read yet');
    expect(text()).toContain('Connect Facebook');
    expect(text()).toContain('to get Facebook campaigns');
  });

  it('shows the track record, or how to start one', async () => {
    const { text } = await setup();
    expect(text()).toContain('2campaigns finished');
    expect(text()).toContain('15kviews delivered');
    expect(text()).toContain('67%drafts on time');
    TestBed.resetTestingModule();
    const fresh = await setup({ ...home, needsYou: [], record: { finished: 0, postsDelivered: 0, viewsDelivered: 0, onTime: null, submitted: 0 } });
    expect(fresh.text()).toContain('Finish your first campaign to start your record.');
    expect(fresh.text()).toContain('You are all caught up.');
  });

  it('offers a retry when Home cannot load', async () => {
    const { text } = await setup(new Error('down'));
    expect(text()).toContain('Could not load your Home.');
  });

  it('asks a creator with no niches to add them, first in Needs you, and counts it', async () => {
    const { el, text } = await setup(home, []);
    const first = el.querySelector('section:first-of-type a.bh-row') as HTMLAnchorElement;
    expect(first.textContent).toContain('Add your niches');
    expect(first.getAttribute('href')).toBe('/home/profile?tab=niches');
    expect(el.querySelector('section:first-of-type .bh-count')?.textContent?.trim()).toBe('5');
    expect(text()).toContain('Without one, no offers can reach you');
  });

  it('with nothing else to do, the niches item still shows instead of "all caught up"', async () => {
    const { text } = await setup({ ...home, needsYou: [] }, []);
    expect(text()).toContain('Add your niches');
    expect(text()).not.toContain('You are all caught up');
  });

  it('says nothing about niches when the creator has some, or when they could not be read', async () => {
    expect((await setup(home, ['Food'])).text()).not.toContain('Add your niches');
    TestBed.resetTestingModule();
    expect((await setup(home, new Error('offline'))).text()).not.toContain('Add your niches');
  });

  it('puts setup that blocks pay first: a post we cannot see, a reconnect, the bank, then niches, accounts and location', async () => {
    const setupList = [
      { key: 'location', kind: 'location' as const, label: 'Add your location', sub: 'Brands see where you are based when choosing creators.', goTo: 'niches' as const, collaborationId: null },
      { key: 'post-41', kind: 'post' as const, label: "We can't see your TikTok post", sub: 'Campaign 1: make sure it is still up and public, or you may not be paid.', goTo: null, collaborationId: 41 },
      { key: 'reconnect-tiktok', kind: 'reconnect' as const, label: 'Reconnect TikTok', sub: "Your sign-in stopped working, so your views can't be read for @ada.t.", goTo: 'socials' as const, collaborationId: null },
      { key: 'bank', kind: 'bank' as const, label: 'Add your bank account', sub: 'is ready to withdraw, but there is no bank account to send it to.', goTo: 'wallet' as const, collaborationId: null, amount: 7000 },
    ];
    const { el, text } = await setup({ ...home, needsYou: [need(1, 'offer')], setup: setupList }, []);
    const rows = Array.from(el.querySelectorAll('section:first-of-type a.bh-row')).map((a) => [a.querySelector('strong')?.textContent?.trim(), a.getAttribute('href')]);
    expect(rows).toEqual([
      ["We can't see your TikTok post", '/home/collaboration/41?as=creator'],
      ['Reconnect TikTok', '/home/profile?tab=socials'],
      ['Add your bank account', '/home/profile?tab=wallet'],
      ['Add your niches', '/home/profile?tab=niches'],
      ['Add your location', '/home/profile?tab=niches'],
      ['Answer this offer', '/home/opportunities?tab=requests'],
    ]);
    expect(text()).toContain('Pay at risk');
    expect(text()).toContain('₦7,000 is ready to withdraw');
    expect(el.querySelector('section:first-of-type .bh-count')?.textContent?.trim()).toBe('6');
  });

  it('works with a server that sends no setup list', async () => {
    const { el } = await setup({ ...home, needsYou: [] });
    expect(el.querySelector('section:first-of-type .bh-count')).toBeNull();
  });
});
