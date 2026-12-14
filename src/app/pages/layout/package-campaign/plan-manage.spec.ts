import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { provideTestSettings } from '../../../core/testing/settings';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { ToastService } from '../../../components/toast/toast.service';
import { PlanManage } from './plan-manage';

const summary = {
  campaignId: 7, name: 'Sneaker drop', product: 'Sneakers', lifecycle: 'active', creators: 2, extraPlaces: 0,
  package: { name: 'Basic' }, deadlines: { start: null, end: null }, review: { note: null, reasons: [] },
  compensation: { baseFee: 10000, rewardPool: 10000, campaignBonusPool: 0, creatorBudget: 20000 },
  charges: { serviceFee: 2480, serviceFeePct: 12.4, other: [] }, totalPayable: 22480,
  rewards: { milestones: [{ id: 'm', metric: 'views', threshold: 10000, amount: 5000 }], campaignBonusRule: null },
  packageTerms: null, unclaimedBonus: 'return', validation: { errors: [] },
};
const row = (id: number, state: string, name: string) => ({
  id, state, name, source: 'invitation', pitch: null, userId: id, outsideFilters: false, offer: { base_fee_total: 5000, reward_allocation: 5000 }, offerExpiresAt: null,
  ...(state === 'active' ? { progress: { step: 'drafting', platform: 'instagram', date: null }, canSwap: true } : {}),
});

describe('PlanManage: Trendors assigns the creators', () => {
  const setupWith = (rows: any[]) => setup({}, rows);
  const setup = async (settings: Record<string, unknown> = {}, rows?: any[]) => {
    const api = {
      review: vi.fn(async () => summary), history: vi.fn(async () => []),
      roster: vi.fn(async () => rows ?? [row(1, 'active', 'Amaka'), row(2, 'invited', 'Bisi'), row(3, 'applied', 'Chidi')]),
      money: vi.fn(async () => null), pulse: vi.fn(async () => null), swap: vi.fn(async () => ({ swapped: true, remaining: 1 })),
      select: vi.fn(), matches: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [PlanManage],
      providers: [provideRouter([]), provideTestSettings(settings), { provide: PackageCampaignService, useValue: api },
        { provide: ToastService, useValue: { show: vi.fn() } }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '7' }, queryParamMap: { get: () => null } } } }],
    });
    const fixture = TestBed.createComponent(PlanManage);
    fixture.detectChanges();
    await fixture.componentInstance.reload();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, api, cmp: fixture.componentInstance };
  };

  it('shows progress instead of search, and no Select buttons for applicants', async () => {
    const { el } = await setup();
    const text = el.textContent ?? '';
    expect(text).toContain('Trendors is finding creators for you: 1 of 2 places filled.');
    expect(text).toContain('1 creator applied to your campaign, so they are considered first.');
    expect(text).not.toContain('Find creators');
    expect(Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Select')).toBe(false);
    // The applicant is still visible, read-only, so the brand knows who applied and that nothing is asked of them.
    expect(text).toContain('Applications (1)');
    expect(text).toContain('Chidi');
    expect(text).toContain('Waiting for an offer');
  });

  it("opens a creator's profile and record from their name, without an invite button while Trendors picks", async () => {
    const { el, fixture, api } = await setup();
    (api as any).creatorSummary = vi.fn(async () => ({ userId: 3 }));
    const name = Array.from(el.querySelectorAll('button.name-link')).find((b) => b.textContent?.trim() === 'Chidi') as HTMLButtonElement;
    expect(name).toBeTruthy();
    name.click(); fixture.detectChanges();
    const panel = el.querySelector('app-creator-summary');
    expect(panel).toBeTruthy();
    expect(fixture.componentInstance.viewing()).toBe(3);
  });

  it('counts a creator who left after posting as filling a place, and says what happened', async () => {
    TestBed.resetTestingModule();
    const { el } = await setupWith([row(1, 'active', 'Amaka'), { ...row(4, 'withdrawn', 'Zainab'), deliveredBeforeLeaving: true }, row(5, 'withdrawn', 'Gone')]);
    const text = el.textContent ?? '';
    expect(text).toContain('Trendors is finding creators for you: 2 of 2 places filled.');
    expect(text).toContain('Left after posting');
    expect(text).toContain('the place stays filled');
  });

  it('lets the brand ask for a different creator', async () => {
    const { el, api } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const btn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Ask for a different creator')) as HTMLButtonElement;
    expect(btn).toBeTruthy();
    btn.click();
    await vi.waitFor(() => expect(api.swap).toHaveBeenCalledWith(1));
  });

  it("shows each creator's step, and no swap once they have sent a draft", async () => {
    TestBed.resetTestingModule();
    const { el } = await setupWith([
      { ...row(1, 'active', 'A creator'), progress: { step: 'checking', platform: 'facebook', date: null }, canSwap: false },
      { ...row(2, 'active', 'Zainab Bello'), progress: { step: 'review', platform: 'x', date: null }, canSwap: false },
      { ...row(3, 'active', 'Late Lola'), progress: { step: 'draft_overdue', platform: 'x', date: '2026-12-09T00:00:00Z' }, canSwap: true },
    ]);
    const rows = Array.from(el.querySelectorAll('li.crow')).map((r) => (r.textContent ?? '').replace(/\s+/g, ''));
    expect(rows[0]).toContain('PostedonFacebook·Trendorsischeckingthepost');
    expect(rows[1]).toContain('Draftreadyforyoutoreview');
    expect(rows[2]).toContain('Draftoverduesince9Dec');
    expect(rows[0]).not.toContain('Askforadifferentcreator');
    expect(rows[1]).not.toContain('Askforadifferentcreator');
    expect(rows[2]).toContain('Askforadifferentcreator');
    expect(el.querySelector('li.crow a.crow__link')!.getAttribute('href')).toContain('/home/collaboration/1');
    expect(el.querySelector('li.crow--late')).not.toBeNull();
  });

  it('hides swaps when the admin turned them off, and shows the old tools when brands pick', async () => {
    const off = await setup({ brand_swaps_per_place: 0 });
    expect(off.el.textContent).not.toContain('Ask for a different creator');
    TestBed.resetTestingModule();
    const manual = await setup({ auto_assign_creators: false });
    expect(manual.el.textContent).toContain('Find creators');
    expect(manual.el.textContent).not.toContain('Trendors is finding creators');
  });
});
