import { TestBed } from '@angular/core/testing';
import { CreatorSummaryPanel } from './creator-summary';
import { PackageCampaignService } from '../../../../core/services/package/package-campaign.service';
import { CreatorSummary } from '../../../../core/models/package/package.model';

const summary = (over: Partial<CreatorSummary> = {}): CreatorSummary => ({
  userId: 7, name: 'ada_creates', displayName: 'Ada Obi', headline: 'Food creator', bio: 'I cook.', location: 'Lagos, Nigeria',
  niches: ['Food'], audience: { locations: ['Nigeria'], gender: null, ageRange: '18-24' }, engagementRate: '4.2%',
  accounts: [
    { platform: 'instagram', handle: 'ada.eats', followers: 15400, verified: false },
    { platform: 'twitter', handle: 'ada', followers: 1300, verified: true },
  ],
  totalFollowers: 16700,
  fit: { score: 72.5, eligible: true, checks: [{ key: 'niche', passed: true, detail: 'Works in Food' }] },
  record: { completed: 3, active: 1, cancelled: 0 },
  onThisCampaign: null,
  ...over,
} as CreatorSummary);

describe('CreatorSummaryPanel', () => {
  async function open(data: CreatorSummary | Error, inputs: Record<string, unknown> = {}) {
    const api = { creatorSummary: vi.fn(async () => { if (data instanceof Error) throw data; return data; }) };
    TestBed.configureTestingModule({ imports: [CreatorSummaryPanel], providers: [{ provide: PackageCampaignService, useValue: api }] });
    const f = TestBed.createComponent(CreatorSummaryPanel);
    f.componentRef.setInput('campaignId', 42);
    f.componentRef.setInput('userId', 7);
    for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    return { f, api, el, text: () => el.textContent?.replace(/\s+/g, ' ') ?? '' };
  }

  it('loads the creator for this campaign', async () => {
    const { api } = await open(summary());
    expect(api.creatorSummary).toHaveBeenCalledWith(42, 7);
  });

  it('shows the fit and every check', async () => {
    const { text } = await open(summary());
    expect(text()).toContain('Fit 72.5%');
    expect(text()).toContain('Meets every filter');
    expect(text()).toContain('✓ Works in Food');
  });

  it('shows followers on every connected account, with X named and verified marked', async () => {
    const { el, text } = await open(summary());
    const rows = Array.from(el.querySelectorAll('.cs__accounts li')).map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows.map((r) => r.replace(/\s/g, ''))).toEqual(['Instagram@ada.eats15k', 'X@ada✓1.3k']);
    expect(text()).toContain('17k followers across 2 accounts.');
  });

  it('shows the full record: availability, finished and dropped work, post results and latest campaigns', async () => {
    const { el, text } = await open(summary({
      accounts: [{ platform: 'instagram', handle: 'ada.eats', followers: 15400, verified: false, usualViews: 1200, recentVideos: 9 }],
      record: {
        completed: 3, active: 2, cancelled: 0, dropped: 1, completionRate: 75, offersAnswered: 5, offersIgnored: 1, offersDeclined: 0,
        results: { posts: 2, views: 4600, likes: 360, comments: 30, shares: 74, avgViews: 2300, engagementRate: 10.09 },
        recent: [{ state: 'withdrawn', at: '2026-12-12T10:46:00Z', title: 'A Basic campaign', yours: false, views: 2000 }, { state: 'completed', at: '2026-11-15T00:00:00Z', title: 'Juice launch', yours: true, views: 2600 }],
        availability: { active: 2, maxActive: 3, full: false, offersPausedUntil: '2027-01-11T10:46:00Z' },
      },
    }));
    expect(el.querySelector('.cs__avail--paused')!.textContent).toContain('No new offers until Jan 11, 2027');
    expect(text()).toContain('Videos usually get ~1.2k views · 9 videos in 60 days');
    const stats = Array.from(el.querySelectorAll('.cs__stats > div')).map((d) => d.textContent!.replace(/\s+/g, ''));
    expect(stats.slice(0, 4)).toEqual(['3Completed', '2Inprogress', '75%Finishwhattheyaccept', '1Dropped']);
    expect(stats.slice(4)).toEqual(['2Verifiedposts', '2.3kViewsperpost', '10.09%Engagement', '4.6kTotalviews']);
    expect(text()).toContain('5 · 1 left to lapse');
    expect(text()).toContain('❤️ 360 likes · 💬 30 comments · ↗️ 74 shares');
    const recent = Array.from(el.querySelectorAll('.cs__recent-list li')).map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(recent[0]).toContain('A Basic campaign');
    expect(recent[1]).toContain('Juice launch (yours)');
  });

  it('says when a creator is full, or free to take an offer', async () => {
    const full = await open(summary({ record: { completed: 0, active: 3, cancelled: 0, availability: { active: 3, maxActive: 3, full: true, offersPausedUntil: null } } }));
    expect(full.text()).toContain('Full: 3 of 3 campaigns in progress');
    TestBed.resetTestingModule();
    const free = await open(summary({ record: { completed: 0, active: 1, cancelled: 0, availability: { active: 1, maxActive: 3, full: false, offersPausedUntil: null } } }));
    expect(free.text()).toContain('Can take an offer now · 1 of 3 campaigns in progress');
  });

  it('says so when no account is connected', async () => {
    const { text } = await open(summary({ accounts: [], totalFollowers: 0 }));
    expect(text()).toContain('No social account connected yet');
  });

  it('lets the brand invite someone outside the filters, and says they miss one', async () => {
    const { f, el, text } = await open(summary({ fit: { score: 10, eligible: false, checks: [{ key: 'followers', passed: false, detail: 'Below 5,000 followers' }] } }));
    expect(text()).toContain('Outside your filters');
    expect(text()).toContain('They miss one of your filters. You can still invite them.');
    const sent: unknown[] = [];
    f.componentInstance.invite.subscribe((e) => sent.push(e));
    (el.querySelector('.cs__btn') as HTMLButtonElement).click();
    expect(sent).toEqual([{ userId: 7, name: 'Ada Obi' }]);
  });

  it('offers no invite to someone already on the campaign', async () => {
    const { el, text } = await open(summary({ onThisCampaign: { collaborationId: 3, state: 'active' } }));
    expect(el.querySelector('.cs__btn')).toBeNull();
    expect(text()).toContain('Already on this campaign');
  });

  it("offers no invite, and says why, when the package's follower range rules them out", async () => {
    const { el, text } = await open(summary({ packageProblem: 'This package is for creators with at least 2,000 followers on X; they have 152.' }));
    expect(el.querySelector('.cs__btn')).toBeNull();
    expect(text()).toContain('at least 2,000 followers on X; they have 152.');
  });

  it('offers no invite when the campaign is not taking creators', async () => {
    const { el } = await open(summary(), { canInvite: false });
    expect(el.querySelector('.cs__btn')).toBeNull();
  });

  it('closes on Escape', async () => {
    const { f } = await open(summary());
    let closed = 0;
    f.componentInstance.closed.subscribe(() => closed++);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(1);
  });

  it('shows the reason when the creator cannot be loaded', async () => {
    const { text } = await open(Object.assign(new Error('x'), { error: { message: 'Creator not found.' } }));
    expect(text()).toContain('Creator not found.');
  });
});
