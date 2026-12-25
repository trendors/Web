import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { BrandHome } from '../../../core/models/package/package.model';
import { BrandHomePage } from './brand-home';

const home: BrandHome = {
  needsYou: [
    { key: 'drafts-54', kind: 'drafts', campaignId: 54, campaign: 'Auralis', label: 'Review 2 drafts', count: 2 },
    { key: 'finish-60', kind: 'finish', campaignId: 60, campaign: 'Spring drop', label: 'Finish your campaign and send it for review', count: 1 },
  ],
  campaigns: [
    { campaignId: 54, name: 'Auralis', lifecycle: 'active', endDate: '2026-12-29T00:00:00Z', places: 5, filled: 2, views: 12_400, postsLive: 1, postsPromised: 2, spent: 15000, funded: 120000 },
    { campaignId: 61, name: 'Glow', lifecycle: 'under_review', endDate: null, places: 3, filled: 0, views: null, postsLive: null, postsPromised: null, spent: null, funded: null },
  ],
};

describe('BrandHomePage', () => {
  const setup = async (data: BrandHome | Error = home) => {
    const api = { brandHome: vi.fn(async () => { if (data instanceof Error) throw data; return data; }) };
    TestBed.configureTestingModule({ imports: [BrandHomePage], providers: [provideRouter([]), { provide: PackageCampaignService, useValue: api }] });
    const f = TestBed.createComponent(BrandHomePage);
    f.detectChanges();
    await f.componentInstance.load();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    return { fx: f, el, api, text: () => (el.textContent ?? '').replace(/\s+/g, ' '), rows: () => Array.from(el.querySelectorAll('a.bh-row')) as HTMLAnchorElement[] };
  };

  it('lists what needs the brand, each row a link to where they act', async () => {
    const { rows } = await setup();
    const [drafts, finish] = rows();
    expect(drafts.textContent).toContain('Review 2 drafts');
    expect(drafts.getAttribute('href')).toBe('/home/plan/54');
    expect(finish.getAttribute('href')).toBe('/home/plan/60/edit');
  });

  it('shows each open campaign: numbers when live, where it stands otherwise', async () => {
    const { rows, text } = await setup();
    const [, , live, review] = rows();
    const flat = (a: Element) => (a.textContent ?? '').replace(/\s+/g, '');
    expect(flat(live)).toContain('Auralis');
    expect(flat(live)).toContain('Live');
    expect(flat(live)).toContain('2/5creators');
    expect(flat(live)).toContain('1postlive');
    expect(flat(live)).toContain('12kviews');
    expect(flat(live)).toContain('₦15,000of₦120,000paidout');
    expect(live.getAttribute('href')).toBe('/home/plan/54');
    expect(flat(review)).toContain('BeingreviewedbyTrendors');
    expect(flat(review)).not.toContain('views');
    expect(text()).toContain("See what's running on Trendors");
    expect(text()).toContain('Their pay and terms are private.');
  });

  it('does not call a campaign live once its end date has passed', async () => {
    const { rows } = await setup({ ...home, needsYou: [], campaigns: [{ ...home.campaigns[0], endDate: '2020-01-01T00:00:00Z' }] });
    expect(rows()[0].textContent).toContain('Wrapping up');
    expect(rows()[0].textContent).toContain('ended 1 Jan');
    expect(rows()[0].querySelector('.bh-stage')!.textContent).not.toContain('Live');
  });

  it('names a draft that has no name yet, and says that the open count includes drafts', async () => {
    const { rows, text } = await setup({ needsYou: [{ ...home.needsYou[1], campaign: '' }], campaigns: [{ ...home.campaigns[1], name: '', lifecycle: 'draft' }] });
    expect(rows()[0].textContent).toContain('Untitled draft');
    expect(rows()[1].textContent).toContain('Untitled draft');
    expect(text()).toContain('1 open, drafts included');
  });

  it('keeps Home short: 3 to-dos with "Show more", 3 campaigns (live first) with "See all"', async () => {
    const need = (i: number) => ({ key: `drafts-${i}`, kind: 'drafts' as const, campaignId: i, campaign: `C${i}`, label: `Review draft ${i}`, count: 1 });
    const camp = (i: number, lifecycle: string) => ({ campaignId: i, name: `Camp ${i}`, lifecycle, endDate: null, places: 1, filled: 0, views: 0, postsLive: 0, postsPromised: 0, spent: 0, funded: 0 });
    const f = await setup({
      needsYou: [1, 2, 3, 4, 5].map(need),
      campaigns: [camp(9, 'draft'), camp(8, 'under_review'), camp(7, 'active'), camp(6, 'closing'), camp(5, 'active')],
    });
    const names = () => f.rows().map((r) => r.querySelector('strong')!.textContent!.trim());
    expect(names()).toEqual(['Review draft 1', 'Review draft 2', 'Review draft 3', 'Camp 7', 'Camp 5', 'Camp 6']);
    const more = f.el.querySelector('button.bh-more') as HTMLButtonElement;
    expect(more.textContent).toContain('Show 2 more');
    more.click();
    f.fx.detectChanges();
    expect(names().slice(0, 5)).toEqual(['Review draft 1', 'Review draft 2', 'Review draft 3', 'Review draft 4', 'Review draft 5']);
    expect(more.textContent).toContain('Show less');
    expect(f.text()).toContain('See all 5 campaigns');
    expect((f.el.querySelector('a.bh-more') as HTMLAnchorElement).getAttribute('href')).toBe('/home/view-campaign');
    expect(f.text()).toContain('5 open');
  });

  it('says so when nothing needs the brand and there are no campaigns, and offers to start one', async () => {
    const { text, el } = await setup({ needsYou: [], campaigns: [] });
    expect(text()).toContain('Nothing needs you right now.');
    expect(text()).toContain('No open campaigns.');
    expect(el.querySelector('a.bh__new')!.getAttribute('href')).toBe('/home/create-campaign/package');
  });

  it('offers to try again when loading fails', async () => {
    const { text } = await setup(new Error('down'));
    expect(text()).toContain('Could not load your campaigns.');
  });

  it('shows results across campaigns, and no price per 1,000 views before anyone is paid', async () => {
    const { text } = await setup({ ...home, results: { campaigns: 2, videos: 6, views: 25_000, spent: 16_860, costPer1000Views: 674.4 } });
    expect(text()).toContain('Videos6');
    expect(text()).toContain('Spent₦16,860');
    expect(text()).toContain('Views25k');
    expect(text()).toContain('Per 1,000 views₦674.4');
    expect(text()).toContain('Across 2 campaigns, live and finished.');
    TestBed.resetTestingModule();
    const early = await setup({ ...home, results: { campaigns: 1, views: 3000, spent: 0, costPer1000Views: null } });
    expect(early.text()).toContain('Per 1,000 views—');
    expect(early.text()).toContain('shows once creators have been paid');
  });

  it('hides results when there is nothing live or finished yet', async () => {
    const { el } = await setup({ ...home, results: { campaigns: 0, views: 0, spent: 0, costPer1000Views: null } });
    expect(el.querySelector('.bh-results')).toBeNull();
  });
});
