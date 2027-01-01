import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { provideTestSettings } from '../../../core/testing/settings';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { ToastService } from '../../../components/toast/toast.service';
import { CollaborationDetail } from './collaboration-detail';
import { SocialAccountsService } from '../../../core/services/creator/social-accounts.service';

const terms = { lines: [], brief: null, base_fee_total: 5000, reward_allocation: 5000, measurement_days: 3, revision_rounds: 2, cancellation_terms_version: 'v1', usage_rights: null, due_date: null, milestones: [], bonus_rule: null, brand_review_days: 3, auto_approval_days: 0, cure_period_days: 2, dispute_window_days: 14, cancel_earned_fee_policy: 'pay_earned' };
const base = { id: 11, content_type: 'post', platform: 'instagram', unit: 1, base_fee: 5000, fee_state: 'reserved', revision_count: 0, due_at: null, draft_url: null, draft_note: null, post_url: null, approved_at: null, verified_at: null, window_ends_at: null, paid_at: null };
const ticket = { available: true, uploadUrl: 'https://api.cloudinary.com/v1_1/t', params: { image: {}, video: {} }, maxMb: 40, maxSeconds: 90, brand: 'Auralis Audio' };

async function setup(as: 'creator' | 'brand', item: Record<string, unknown>, tk: unknown = ticket, termsOver: Record<string, unknown> = {}) {
  const api = {
    terms: vi.fn(async () => [{ terms: { ...terms, ...termsOver } }]), content: vi.fn(async () => [item]), rewards: vi.fn(async () => null), disputes: vi.fn(async () => []),
    mine: vi.fn(async () => [{ id: 5, campaign: 'Launch', state: 'active' }]), roster: vi.fn(async () => [{ id: 5, name: 'Chinedu', state: 'active' }]),
    contentHistory: vi.fn(async () => []), draftUploadTicket: vi.fn(async () => tk), submitDraft: vi.fn(async () => ({})),
    draftFile: vi.fn(async () => ({ url: 'https://res.cloudinary.com/t/video/authenticated/s--sig--/draft.mp4', kind: 'video' })),
  };
  TestBed.configureTestingModule({
    imports: [CollaborationDetail],
    providers: [provideRouter([]), provideTestSettings(), { provide: PackageCampaignService, useValue: api }, { provide: ToastService, useValue: { show: vi.fn() } },
      { provide: SocialAccountsService, useValue: { mine: vi.fn(async () => []) } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '5' }, queryParamMap: { get: (k: string) => (k === 'as' ? as : k === 'c' ? '9' : null) } } } }],
  });
  const f = TestBed.createComponent(CollaborationDetail);
  f.detectChanges();
  await f.componentInstance.reload();
  await vi.waitFor(() => expect(as === 'creator' && termsOver['draft_review'] !== false ? api.draftUploadTicket : api.content).toHaveBeenCalled());
  await f.whenStable();
  f.detectChanges();
  const text = () => (f.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
  return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement, api, text };
}

describe('CollaborationDetail: drafts', () => {
  it('tells the creator their upload is protected, warns against posting early, and offers a private link with a watermark tip', async () => {
    const { el, text } = await setup('creator', { ...base, state: 'awaiting_submission' });
    expect(text()).toContain('Your draft is protected');
    expect(text()).toContain('Only Auralis Audio and Trendors can view it, and there is no download option.');
    expect(text()).toContain("the brand's name and your @username");
    expect(text()).toContain('there is no download option');
    expect(text()).toContain('A photo, or a video up to 40 MB and 90 seconds.');
    expect(text()).toContain('Do not post it on your account yet.');
    expect(text()).toContain('Share a private link instead');
    expect(text()).toContain('Add your own watermark first');
    expect(el.querySelector('input[type=file]')?.getAttribute('accept')).toBe('image/*,video/*');
  });

  it('sends the uploaded file with the draft', async () => {
    const { c, api } = await setup('creator', { ...base, state: 'awaiting_submission' });
    (c as any).setUp(11, { progress: 100, fileId: 'trendors/drafts/draft-11-1', name: 'cut.mp4' });
    c.fv(11).note = 'first cut';
    expect(c.canSubmitDraft({ ...base, state: 'awaiting_submission' } as any)).toBe(true);
    await c.draft({ ...base, state: 'awaiting_submission' } as any);
    expect(api.submitDraft).toHaveBeenCalledWith(11, { url: undefined, note: 'first cut', fileId: 'trendors/drafts/draft-11-1' });
  });

  it('opens the private link when uploads are unavailable', async () => {
    const { el, text } = await setup('creator', { ...base, state: 'awaiting_submission' }, { available: false, reason: 'budget' });
    expect(text()).toContain('Uploads are paused for a little while.');
    expect(text()).not.toContain('Your draft is protected');
    expect((el.querySelector('details.private-link') as HTMLDetailsElement).open).toBe(true);
  });

  it('lets the brand watch the watermarked draft, without a download option', async () => {
    const { f, el, api, text } = await setup('brand', { ...base, state: 'in_review', draft_file_id: 'trendors/drafts/draft-11-1', draft_file_kind: 'video' });
    expect(text()).toContain('Watermarked with your name and private to you and Trendors.');
    (Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Watch draft')) as HTMLButtonElement).click();
    await vi.waitFor(() => expect(api.draftFile).toHaveBeenCalledWith(11));
    await f.whenStable();
    f.detectChanges();
    const video = el.querySelector('video.draft-media') as HTMLVideoElement;
    expect(video.getAttribute('controlsList')).toContain('nodownload');
    expect(video.hasAttribute('disablePictureInPicture')).toBe(true);
  });

  it('says when a settled draft\'s file was deleted', async () => {
    const { text } = await setup('brand', { ...base, state: 'verified', draft_file_id: null, draft_file_removed_at: '2026-12-01T00:00:00Z' });
    expect(text()).toContain('The uploaded file was deleted after the work was settled.');
  });

  it('on a campaign without draft review, asks the creator to post straight away, with no draft form', async () => {
    const { el, api, text } = await setup('creator', { ...base, state: 'awaiting_submission' }, ticket, { draft_review: false, revision_rounds: 0 });
    expect(text()).toContain('Next step: publish your post');
    expect(text()).toContain('No draft review on this campaign: post it straight away');
    expect(text()).toContain('No draft review');
    expect(text()).not.toContain('Submit for review');
    expect(text()).not.toContain('Revisions 0/0');
    expect(el.querySelector('input[type=file]')).toBeNull();
    expect(api.draftUploadTicket).not.toHaveBeenCalled();
  });
});
