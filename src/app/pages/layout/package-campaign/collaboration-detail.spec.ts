import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { provideTestSettings } from '../../../core/testing/settings';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { ToastService } from '../../../components/toast/toast.service';
import { SocialAccountsService } from '../../../core/services/creator/social-accounts.service';
import { CollaborationDetail } from './collaboration-detail';

const brief = { description: 'Show the sneakers', handles: { instagram: '@kicksco' }, hashtags: ['#ad', '#SneakerDrop'], link: null, promo_code: null, dos: null, donts: null, notes: null };
const terms = { lines: [], brief, base_fee_total: 5000, reward_allocation: 5000, measurement_days: 3, revision_rounds: 2, cancellation_terms_version: 'v1', usage_rights: null, due_date: null, milestones: [], bonus_rule: null, brand_review_days: 3, auto_approval_days: 0, cure_period_days: 2, dispute_window_days: 14, cancel_earned_fee_policy: 'pay_earned' };
const item = { id: 11, content_type: 'post', platform: 'instagram', unit: 1, base_fee: 5000, state: 'verified', fee_state: 'earned', revision_count: 0, due_at: null, draft_url: null, draft_note: null, post_url: 'https://instagram.com/p/x', approved_at: null, verified_at: null, window_ends_at: null, paid_at: null, caption_missing: ['#SneakerDrop'] };

describe('CollaborationDetail: the brief and the caption check', () => {
  const setup = async (as: 'creator' | 'brand', accounts: { platform: string; via?: 'bio' | 'login' }[] = [], over: Record<string, unknown> = {}, active = false) => {
    const toast = { show: vi.fn() };
    const api = {
      terms: vi.fn(async () => [{ terms }]), content: vi.fn(async () => [{ ...item, ...over }]), rewards: vi.fn(async () => null), disputes: vi.fn(async () => []),
      mine: vi.fn(async () => (active ? [{ id: 5, state: 'active', campaign: 'Kicks', campaignId: 3 }] : [])), roster: vi.fn(async () => []), history: vi.fn(async () => []), readings: vi.fn(async () => []),
      recheckCaption: vi.fn(async () => ({ missing: [] })),
    };
    TestBed.configureTestingModule({
      imports: [CollaborationDetail],
      providers: [provideRouter([]), provideTestSettings(), { provide: PackageCampaignService, useValue: api }, { provide: ToastService, useValue: toast },
        { provide: SocialAccountsService, useValue: { mine: vi.fn(async () => accounts) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '5' }, queryParamMap: { get: (k: string) => (k === 'as' ? as : null) } } } }],
    });
    const f = TestBed.createComponent(CollaborationDetail);
    f.detectChanges();
    await f.componentInstance.reload();
    f.detectChanges();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    return { el: f.nativeElement as HTMLElement, api, toast };
  };

  it('shows the creator the brief, what the caption is missing, and a way to check again', async () => {
    const { el, api, toast } = await setup('creator');
    const text = (el.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('The brief');
    expect(text).toContain('Instagram: @kicksco');
    expect(text).toContain('Your caption is missing #SneakerDrop from the brief.');
    const btn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Check my caption again')) as HTMLButtonElement;
    btn.click();
    await vi.waitFor(() => expect(api.recheckCaption).toHaveBeenCalledWith(11));
    await vi.waitFor(() => expect(toast.show).toHaveBeenCalledWith('Thanks, your caption has everything from the brief.', 'success', 5000));
  });

  it('tells the brand without offering them the button', async () => {
    const { el } = await setup('brand');
    expect(el.textContent).toContain("We've asked the creator to add it.");
    expect(el.textContent).not.toContain('Check my caption again');
  });

  it('says a person is confirming the numbers once the pay time is well past and pay is still undecided', () => {
    const c = TestBed.runInInjectionContext(() => Object.create(CollaborationDetail.prototype)) as CollaborationDetail;
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    expect(c.payTimePassed(ago(3))).toBe(true);
    expect(c.payTimePassed(ago(1))).toBe(false); // the hourly check may simply not have run yet
    expect(c.payTimePassed(ago(-5))).toBe(false);
    expect(c.payTimePassed(null)).toBe(false);
    expect(c.payCheckLate(ago(20))).toBe(false);
    expect(c.payCheckLate(ago(48))).toBe(true); // no longer "usually less than a day"
  });

  it('names the site a draft or post link points to instead of printing the whole address', () => {
    const c = Object.create(CollaborationDetail.prototype) as CollaborationDetail;
    expect(c.siteOf('https://www.instagram.com/p/AbC123xyz/?igsh=very-long-tracking-code')).toBe('instagram.com');
    expect(c.siteOf('https://m.facebook.com/story.php?id=1')).toBe('facebook.com');
    expect(c.siteOf('https://drive.google.com/file/d/1/view')).toBe('drive.google.com');
    expect(c.siteOf('not a link')).toBe('the link');
  });

  it('tells a creator whose account was added with a bio code that their pay waits for a person, and how to sign in', async () => {
    const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');
    const a = await setup('creator', [{ platform: 'instagram', via: 'bio' }], {}, true);
    expect(text(a.el)).toContain('Your pay waits for our team');
    expect(text(a.el)).toContain('Your Instagram was added with a bio code');
    expect(a.el.querySelector('a[href*="/home/profile"]')?.getAttribute('href')).toContain('tab=socials');
    TestBed.resetTestingModule();
    const pre = await setup('creator', [{ platform: 'instagram', via: 'bio' }], { state: 'awaiting_publication', post_url: null, caption_missing: [] }, true);
    expect(text(pre.el)).toContain('Get paid faster: sign in before you post');
    TestBed.resetTestingModule();
    const b = await setup('creator', [{ platform: 'instagram', via: 'login' }, { platform: 'tiktok', via: 'bio' }], {}, true);
    expect(text(b.el)).not.toContain('bio code');
    TestBed.resetTestingModule();
    const c = await setup('brand', [{ platform: 'instagram', via: 'bio' }], {}, true);
    expect(text(c.el)).not.toContain('bio code');
  });
});
