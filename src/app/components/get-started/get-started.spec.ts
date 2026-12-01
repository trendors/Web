import { TestBed } from '@angular/core/testing';
import { provideAppMockStore } from '../../core/testing/mock-store';
import { provideTestDefaults } from '../../core/testing/test-providers';
import { selectCurrentUser } from '../../store/auth/sharedState/auth.selector';
import { ActiveProfileService } from '../../core/services/activeprofile.service';
import { NichesService } from '../../core/services/creator/niches.service';
import { PackageCampaignService } from '../../core/services/package/package-campaign.service';
import { GetStarted } from './get-started';
import { ProfileSummaryService } from '../../core/services/profile-summary/profile-summary.service';
import { CampaignService } from '../../core/services/campaign/campaign.service';
import { WalletService } from '../../core/services/wallet/wallet.service';
import { of } from 'rxjs';

describe('GetStarted', () => {
  const setup = async (user: any, role: 'brand' | 'creative', over: { niches?: string[]; eligible?: number; mine?: number; brand?: { campaigns?: number; balance?: number; live?: number; creators?: number } } = {}) => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [GetStarted],
      providers: [...provideTestDefaults(), provideAppMockStore({ selectors: [{ selector: selectCurrentUser, value: user }] })],
    });
    vi.spyOn(TestBed.inject(NichesService), 'load').mockResolvedValue({ niches: over.niches ?? [], pendingFrom: null });
    const pkg = TestBed.inject(PackageCampaignService);
    vi.spyOn(pkg, 'discover').mockResolvedValue({ eligible: Array(over.eligible ?? 0).fill({}), ineligibleCount: 0 } as any);
    vi.spyOn(pkg, 'mine').mockResolvedValue(Array(over.mine ?? 0).fill({}) as any);
    const b = over.brand ?? {};
    vi.spyOn(TestBed.inject(ProfileSummaryService), 'get').mockResolvedValue({ profile: 'brand', live: b.live ?? 0, creators: b.creators ?? 0, paidOut: 0, inEscrow: 0 } as any);
    vi.spyOn(TestBed.inject(CampaignService), 'getCampaigns').mockReturnValue(of(Array(b.campaigns ?? 0).fill({})) as any);
    vi.spyOn(TestBed.inject(WalletService), 'getUserWallet').mockReturnValue(of({ balance: b.balance ?? 0 }) as any);
    TestBed.inject(ActiveProfileService).setActiveProfile(role);
    const f = TestBed.createComponent(GetStarted);
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r, 0)); // let the account lookups finish
    f.detectChanges();
    return f;
  };
  const text = (f: any) => (f.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  it('shows a new creator the first steps', async () => {
    const f = await setup({ id: 1 }, 'creative');
    expect(text(f)).toContain('Get set up to earn');
    expect(text(f)).toContain('Connect X, Instagram or Facebook');
    expect(text(f)).toContain('4 steps left');
  });

  it('ticks what is already done and names the matching campaigns', async () => {
    const f = await setup({ id: 1, twitter_handle: 'ada', paystackRecipientCode: 'RCP_x' }, 'creative', { niches: ['Fashion'], eligible: 2 });
    expect(text(f)).toContain('See the 2 campaigns you can apply for');
    expect(text(f)).toContain('1 step left');
  });

  it('disappears once everything is done', async () => {
    const f = await setup({ id: 1, twitter_handle: 'ada', paystackRecipientCode: 'RCP_x' }, 'creative', { niches: ['Fashion'], mine: 1 });
    expect(text(f)).not.toContain('Get set up');
  });

  it('can be hidden, and stays hidden', async () => {
    const f = await setup({ id: 7 }, 'creative');
    (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.gs__hide')!.click();
    f.detectChanges();
    expect(text(f)).not.toContain('Get set up');
    expect(localStorage.getItem('getStarted:7:creative')).toBe('1');
  });

  it('gives a brand its three places to go', async () => {
    const f = await setup({ id: 2 }, 'brand');
    expect(text(f)).toContain('Create your first campaign');
    expect(text(f)).toContain('Fund your wallet');
  });

  it('ticks a brand\'s steps from the account', async () => {
    const f = await setup({ id: 2, trendors_id: 'T2' }, 'brand', { brand: { campaigns: 1, balance: 5000 } });
    expect(text(f)).toContain('1 step left');
  });

  it('disappears for a brand that has done everything', async () => {
    const f = await setup({ id: 2, trendors_id: 'T2' }, 'brand', { brand: { campaigns: 2, live: 2, creators: 1 } });
    expect(text(f)).not.toContain('Get started');
  });

  it('counts a connected Instagram account like X', async () => {
    const f = await setup({ id: 1, users_media_data: [{ social_media_name: 'instagram' }] }, 'creative');
    expect(text(f)).toContain('3 steps left');
  });
});

