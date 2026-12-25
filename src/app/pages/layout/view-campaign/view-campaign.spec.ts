import { provideAppMockStore } from '../../../core/testing/mock-store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { MockStore } from '@ngrx/store/testing';

import { ViewCampaign } from './view-campaign';
import { selectCampaignList } from '../../../store/campaign/campaign.selector';
import { selectCurrentUser } from '../../../store/auth/sharedState/auth.selector';
import { environment } from '../../../../environments/environment';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import {
  mockBrandUser,
  mockCampaigns,
} from '../../../core/testing/campaign.fixtures';

describe('ViewCampaign', () => {
  let component: ViewCampaign;
  let fixture: ComponentFixture<ViewCampaign>;
  let router: Router;
  let store: MockStore;

  const packageApi = { creatorCounts: vi.fn(async () => [{ campaignId: 1, total: 5, active: 2, done: 1 }, { campaignId: 2, total: 1, active: 0, done: 0 }]) };

  beforeEach(async () => {
    packageApi.creatorCounts.mockClear();
    await TestBed.configureTestingModule({
      imports: [ViewCampaign],
      providers: [
        provideRouter([]),
        provideAppMockStore(),
        { provide: PackageCampaignService, useValue: packageApi },
      ],
    }).compileComponents();

    store = TestBed.inject(MockStore);
    store.overrideSelector(selectCampaignList, mockCampaigns);
    store.overrideSelector(selectCurrentUser, mockBrandUser as any);

    fixture = TestBed.createComponent(ViewCampaign);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should list every campaign when the platform filter is "all"', async () => {
    const campaigns = await firstValueFrom(component.filteredCampaigns$);
    expect(campaigns).toHaveLength(3);
  });

  it('should filter campaigns by platform', async () => {
    component.setPlatform('instagram');
    const campaigns = await firstValueFrom(component.filteredCampaigns$);
    expect(campaigns.map((c) => c.name)).toEqual(['GlowSkin Skincare Launch']);
  });

  it('should sort newest first by default and oldest on toggle', async () => {
    const newest = await firstValueFrom(component.filteredCampaigns$);
    expect(newest.map((c) => c.id)).toEqual([1, 3, 2]);
    component.toggleSort();
    const oldest = await firstValueFrom(component.filteredCampaigns$);
    expect(oldest.map((c) => c.id)).toEqual([2, 3, 1]);
  });

  it('should derive distinct platform options from the campaigns', async () => {
    const options = await firstValueFrom(component.platformOptions$);
    expect(options).toEqual(['instagram', 'tiktok', 'twitter', 'youtube']);
  });

  it('reads the creator counts of the whole list in one request', () => {
    expect(packageApi.creatorCounts).toHaveBeenCalledTimes(1);
    expect(component.countsFor(1)).toEqual({ total: 5, active: 2, done: 1 });
    expect(component.countsFor(3)).toEqual({ total: 0, active: 0, done: 0 });
    expect(component.enrolledTotal()).toBe(6);
  });

  it('does not show zeros while the counts are loading or when they failed', () => {
    const stats = () => { fixture.detectChanges(); return (fixture.nativeElement as HTMLElement).querySelector('.campaign-stat--total .stat-num')!.textContent!.trim(); };
    const heading = () => (fixture.nativeElement as HTMLElement).querySelector('.list-sub')!.textContent!;
    expect(stats()).toBe('5');
    expect(heading()).toContain('6 influencers enrolled');
    component.countsState.set('loading');
    expect(stats()).toBe('…');
    expect(heading()).not.toContain('enrolled');
    component.countsState.set('failed');
    expect(stats()).toBe('—');
  });

  it('gives no totals when there is no list to total: not loaded, or failed to load', () => {
    const heading = () => { store.refreshState(); fixture.detectChanges(); return (fixture.nativeElement as HTMLElement).querySelector('.list-sub'); };
    expect(heading()).not.toBeNull();
    store.overrideSelector(selectCampaignList, []);
    expect(heading()).toBeNull();
  });

  it('counts as live exactly the campaigns labelled Live, dates or no dates', async () => {
    const c = (id: number, over: object) => ({ ...mockCampaigns[0], id, lifecycle: 'active', payment_status: 'paid', start_date: null, end_date: null, ...over }) as any;
    store.overrideSelector(selectCampaignList, [c(1, {}), c(2, { start_date: '2000-01-01', end_date: '2999-01-01' }), c(3, { end_date: '2000-01-01' }), c(4, { lifecycle: 'draft' })]);
    store.refreshState();
    expect(await firstValueFrom(component.activeCount$)).toBe(2);
  });

  it('should parse JSON-wrapped and plain platform entries', () => {
    expect(component.getPlatforms(mockCampaigns[0].platforms)).toEqual(['instagram', 'tiktok']);
    expect(component.getPlatforms(mockCampaigns[2].platforms)).toEqual(['twitter']);
  });

  it('should format date ranges from real fields', () => {
    expect(component.formatDateRange(mockCampaigns[0])).toBe('Mar 1 – Apr 30, 2026');
    expect(component.formatDateRange(mockCampaigns[2])).toBe('No dates set');
  });

  it('should resolve a thumbnail for campaigns with files and none without', () => {
    expect(component.campaignImage(mockCampaigns[0])).toBe(
      `${environment.apiUrl}/uploads/campaigns/glowskin-hero.jpg`,
    );
    expect(component.campaignImage(mockCampaigns[1])).toBeNull();
  });

  it('openModal should navigate to the detail page of the clicked campaign', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');
    component.openModal(mockCampaigns[2]);
    expect(navigateSpy).toHaveBeenCalledWith(['/home/view-campaign', 3]);
  });

  it('opens a share campaign on how its shares are going', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');
    component.openModal({ ...mockCampaigns[2], is_share: true });
    expect(navigateSpy).toHaveBeenCalledWith(['/home/share-campaign', 3]);
  });

  it('labels package and share campaigns in the list, and leaves the rest alone', async () => {
    store.overrideSelector(selectCampaignList, [
      { ...mockCampaigns[0], id: 1, name: 'Plain', is_package: false, is_share: false },
      { ...mockCampaigns[0], id: 2, name: 'Pkg', is_package: true },
      { ...mockCampaigns[0], id: 3, name: 'Sh', is_share: true },
    ]);
    store.refreshState();
    await fixture.whenStable();
    fixture.detectChanges();
    const chips = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.campaign-tags')).map((n) => n.querySelector('.kind-chip')?.textContent?.trim() ?? null);
    expect(chips).toEqual([null, 'Package', 'Share']);
  });

  it("says why a campaign of the owner's is not live", () => {
    const c = (over: Record<string, unknown>) => ({ ...mockCampaigns[0], ...over }) as any;
    expect(component.stateChip(c({ lifecycle: 'draft' }))?.label).toBe('Draft');
    expect(component.stateChip(c({ lifecycle: 'under_review' }))?.label).toBe('In review');
    expect(component.stateChip(c({ lifecycle: 'active', payment_status: 'awaiting_payment' }))?.label).toBe('Awaiting payment');
    expect(component.stateChip(c({ lifecycle: 'cancelled' }))?.label).toBe('Cancelled');
    expect(component.stateChip(c({ lifecycle: 'completed' }))?.label).toBe('Ended');
    expect(component.stateChip(c({ lifecycle: 'active', status: 'paused' }))?.label).toBe('Paused');
    expect(component.stateChip(c({ lifecycle: 'active', payment_status: 'paid' }))).toBeNull();
    // A live campaign still says so, and the dates decide the rest.
    expect(component.statusOf(c({ lifecycle: 'active', payment_status: 'paid', start_date: '2000-01-01', end_date: '2999-01-01' })).label).toBe('Live');
    expect(component.statusOf(c({ lifecycle: 'active', payment_status: 'paid', start_date: '2999-01-01', end_date: '2999-02-01' })).label).toBe('Starts soon');
    expect(component.statusOf(c({ lifecycle: 'active', payment_status: 'paid', start_date: '2000-01-01', end_date: '2000-02-01' })).label).toBe('Ended');
    expect(component.statusOf(c({ lifecycle: 'draft' })).label).toBe('Draft');
  });

  it('does not count a campaign that is not live as active, whatever its dates', () => {
    const today = new Date().toISOString().slice(0, 10);
    const live = { ...mockCampaigns[0], start_date: today, end_date: '2999-01-01', lifecycle: 'active', payment_status: 'paid' } as any;
    expect(component.isActiveCampaign(live)).toBe(true);
    expect(component.isActiveCampaign({ ...live, payment_status: 'awaiting_payment' })).toBe(false);
    expect(component.isActiveCampaign({ ...live, lifecycle: 'draft' })).toBe(false);
  });

  it('shows the state beside the name', async () => {
    store.overrideSelector(selectCampaignList, [{ ...mockCampaigns[0], id: 9, name: 'Unpaid', payment_status: 'awaiting_payment' } as any]);
    store.refreshState();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.campaign-tags .state-chip')?.textContent?.trim()).toBe('Awaiting payment');
  });

  it('opens a package campaign on its own management page', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');
    component.openModal({ ...mockCampaigns[2], is_package: true });
    expect(navigateSpy).toHaveBeenCalledWith(['/home/plan', 3]);
  });
});
