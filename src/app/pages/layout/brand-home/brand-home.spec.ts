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
    return { el, api, text: () => (el.textContent ?? '').replace(/\s+/g, ' '), rows: () => Array.from(el.querySelectorAll('a.bh-row')) as HTMLAnchorElement[] };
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
});
