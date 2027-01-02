import { CampaignMaterialsView } from './campaign-materials/campaign-materials';
import { CampaignBriefView, hasBrief } from './campaign-brief/campaign-brief';
import { PrivateAmountPipe } from '../../../core/pipes/private-amount.pipe';
import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ToastService } from '../../../components/toast/toast.service';
import { ContentItem, Dispute, DraftUploadTicket, MetricInput, OfferTerms, RewardsView, WorkflowEvent } from '../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { SocialAccountsService } from '../../../core/services/creator/social-accounts.service';
import { DraftKind, draftProblem, kindOf, sendDraft, videoSeconds } from './draft-upload';
import { anyOfText, errText, label, naira, platformName, timeLeft, tone } from './package-format';

/** Posts on these, from an account added with a bio code, are read by a person (no sign-in to read them with). */
const BIO_READ_BY_HAND = ['instagram', 'facebook', 'tiktok'];

interface ItemForm { url: string; screenshot: string; note: string; reason: string }
/** One item's draft upload: the server's permission, then the file's progress and stored id. */
interface DraftUpload { ticket?: DraftUploadTicket; ticketAt?: number; progress: number | null; fileId?: string; name?: string; error?: string; cancel?: () => void }
type DraftView = { url: string; kind: DraftKind } | 'loading';
/** Get a fresh permission when the one in hand is older than this (the server's is good for 50 minutes). */
const TICKET_FRESH_MS = 40 * 60_000;
const DRAFTABLE = ['awaiting_submission', 'revision_requested'];
const emptyMetrics = (): MetricInput => ({ views: 0, likes: 0, comments: 0, shares: 0, trending: false, evidence_url: '', note: '' });

/**
 * One collaboration, for the creator doing the work or the brand reviewing it.
 * Both read the same terms, content states and money figures from the server;
 * which buttons show depends on who is looking and on the item's state, and
 * the server refuses anything the viewer may not do.
 */
@Component({
  selector: 'app-collaboration-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CampaignBriefView, CampaignMaterialsView, PrivateAmountPipe],
  templateUrl: './collaboration-detail.html',
  styleUrl: './package.shared.scss',
})
export class CollaborationDetail implements OnInit {
  readonly Math = Math;
  readonly hasBrief = hasBrief;
  private readonly api = inject(PackageCampaignService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly socials = inject(SocialAccountsService);

  readonly label = label;
  readonly tone = tone;
  readonly naira = naira;
  readonly timeLeft = timeLeft;

  /** When the earliest open results window closes: that is when the bonus is decided. */
  nextWindow(): string | null {
    const open = (this.rewards()?.windows ?? []).filter((w) => w.msLeft > 0).map((w) => w.endsAt).sort();
    return open[0] ?? null;
  }
  /** "1 view", "2,500 views": a milestone's target in words. */
  milestoneText(threshold: number, metric: string) {
    const word = threshold === 1 ? metric.replace(/s$/, '') : metric;
    return `${threshold.toLocaleString('en-NG')} ${word}`;
  }
  windowText(t: { measurement_hours?: number | null; measurement_days: number | null }) {
    const h = t.measurement_hours;
    if (h) return h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hour${h === 1 ? '' : 's'}`;
    return `${t.measurement_days} day${t.measurement_days === 1 ? '' : 's'}`;
  }

  readonly id = Number(this.route.snapshot.paramMap.get('id'));
  readonly viewer: 'brand' | 'creator' = this.route.snapshot.queryParamMap.get('as') === 'brand' ? 'brand' : 'creator';
  readonly campaignId = Number(this.route.snapshot.queryParamMap.get('c')) || null;

  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal<string | null>(null);
  readonly who = signal<{ name?: string; campaign?: string; state?: string }>({});
  /** The campaign, for its brief photos and videos: from the address for the brand, from their own list for the creator. */
  readonly campaignOf = signal<number | null>(this.campaignId);
  /** The creator's Instagram, Facebook and TikTok accounts added with a bio code: Trendors cannot read their posts. */
  readonly bioPlatforms = signal<string[]>([]);
  /** When the creator accepted (or joined): a first come place's clock starts here. */
  readonly acceptedAt = signal<string | null>(null);
  /** First come places: when the creator's turn runs out, or null when it is not known. */
  placeDue(i: ContentItem, days: number): Date | null {
    const from = i.state === 'awaiting_submission' ? this.acceptedAt() : i.state === 'awaiting_publication' ? i.approved_at : null;
    return from ? new Date(new Date(from).getTime() + days * 86_400_000) : null;
  }
  readonly terms = signal<OfferTerms | null>(null);
  readonly items = signal<ContentItem[]>([]);
  readonly rewards = signal<RewardsView | null>(null);
  readonly disputes = signal<Dispute[]>([]);
  readonly histories = signal<Record<number, WorkflowEvent[]>>({});
  readonly openItem = signal<number | null>(null);

  readonly uploads = signal<Record<number, DraftUpload>>({});
  readonly draftViews = signal<Record<number, DraftView>>({});

  forms: Record<number, ItemForm> = {};
  metrics: Record<number, MetricInput> = {};
  stopReason = '';
  disputeFor: { itemId?: number; rewardId?: number } | null = null;
  disputeReason = '';
  disputeUrl = '';
  evidenceNote: Record<number, string> = {};

  readonly isActive = computed(() => this.who().state === 'active');
  readonly rounds = computed(() => this.terms()?.revision_rounds ?? 0);
  /** False on campaigns whose package skips draft review: creators post straight away. */
  readonly draftReview = computed(() => this.terms()?.draft_review !== false);

  ngOnInit() { this.reload(); }

  fv(id: number): ItemForm { return (this.forms[id] ??= { url: '', screenshot: '', note: '', reason: '' }); }
  mv(id: number): MetricInput { return (this.metrics[id] ??= emptyMetrics()); }

  async reload() {
    try {
      const [terms, items, rewards, disputes] = await Promise.all([
        this.api.terms(this.id), this.api.content(this.id), this.api.rewards(this.id), this.api.disputes(this.id),
      ]);
      this.terms.set(terms.length ? terms[terms.length - 1].terms : null);
      this.items.set(items);
      // A creator whose work was sent back needs to see why without opening History.
      for (const it of items) if (it.state === 'revision_requested' || it.state === 'awaiting_publication') void this.loadHistory(it.id, true);
      this.rewards.set(rewards);
      this.disputes.set(disputes);
      this.error.set('');
      // A new draft may have replaced the one on screen: show the Watch button again rather than an old file.
      this.draftViews.set({});
      await this.loadWho();
      if (this.viewer === 'creator') void this.loadBio();
      void this.loadTickets();
    } catch (e: any) {
      this.error.set(errText(e, 'Could not load this collaboration.'));
    } finally {
      this.loading.set(false);
    }
  }

  private async loadWho() {
    try {
      if (this.viewer === 'creator') {
        const row = (await this.api.mine()).find((c) => c.id === this.id);
        if (row) { this.who.set({ campaign: row.campaign, state: row.state }); this.campaignOf.set(row.campaignId); this.acceptedAt.set(row.acceptedAt ?? null); }
      } else if (this.campaignId) {
        const row = (await this.api.roster(this.campaignId)).find((c) => c.id === this.id);
        if (row) this.who.set({ name: row.name, state: row.state });
      }
    } catch { /* the header just stays generic */ }
  }

  private async loadBio() {
    try {
      const mine = await this.socials.mine();
      this.bioPlatforms.set(mine.filter((a) => a.via === 'bio' && BIO_READ_BY_HAND.includes(a.platform.toLowerCase())).map((a) => a.platform.toLowerCase()));
    } catch { /* no nudge, nothing else changes */ }
  }

  /** The platforms this post may go on that were added with a bio code, by name ("TikTok"), for the sign-in nudge. */
  bioNames(i: ContentItem): string[] {
    const bio = this.bioPlatforms();
    if (!bio.length) return [];
    const anyOf = this.terms()?.platforms;
    const could = i.state === 'awaiting_publication' || i.state === 'awaiting_submission' ? (anyOf?.length ? anyOf : [i.platform]) : [i.platform];
    return [...new Set(could.map((p) => String(p).toLowerCase()).filter((p) => bio.includes(p)))].map((p) => platformName(p));
  }
  namesText(names: string[]) { return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? ''; }

  /** The creator edited their caption: read the post again for the brand's handle and hashtags. */
  async recheckCaption(itemId: number) {
    this.busy.set(`cap${itemId}`);
    try {
      const r = await this.api.recheckCaption(itemId);
      this.toast.show(r.missing.length ? `Still missing ${r.missing.join(' ')}. It can take a minute for an edit to show; try again shortly.` : 'Thanks, your caption has everything from the brief.', r.missing.length ? 'error' : 'success', 5000);
      await this.reload();
    } catch (e: any) {
      this.toast.show(errText(e), 'error', 5000);
    } finally {
      this.busy.set(null);
    }
  }

  async act(key: string, fn: () => Promise<unknown>, done: string) {
    this.busy.set(key);
    try {
      await fn();
      this.toast.show(done, 'success');
      await this.reload();
      const open = this.openItem();
      if (open) await this.loadHistory(open, true);
    } catch (e: any) {
      this.toast.show(errText(e), 'error', 5000);
    } finally {
      this.busy.set(null);
    }
  }

  /* ----------------------------------------------------------- content work */

  draft(i: ContentItem) {
    const f = this.fv(i.id);
    const fileId = this.up(i.id).fileId;
    return this.act(`d${i.id}`, () => this.api.submitDraft(i.id, { url: f.url.trim() || undefined, note: f.note.trim() || undefined, fileId }), 'Sent for review.')
      .then(() => { this.forms[i.id] = { url: '', screenshot: '', note: '', reason: '' }; this.setUp(i.id, { progress: null, fileId: undefined, name: undefined, error: undefined }); });
  }

  /* ----------------------------------------------------------- draft uploads */

  up(id: number): DraftUpload { return this.uploads()[id] ?? { progress: null }; }
  private setUp(id: number, patch: Partial<DraftUpload>) { this.uploads.update((m) => ({ ...m, [id]: { ...(m[id] ?? { progress: null }), ...patch } })); }
  uploadsOn(id: number) { const t = this.up(id).ticket; return !!t && t.available; }
  uploading(id: number) { return this.up(id).progress !== null && !this.up(id).fileId; }
  canSubmitDraft(i: ContentItem) { return !this.uploading(i.id) && (!!this.up(i.id).fileId || !!this.fv(i.id).url.trim()); }

  /** For each draft the creator can hand in: may they upload, and up to what size (shown before they pick a file). */
  private async loadTickets() {
    if (this.viewer !== 'creator' || !this.isActive() || !this.draftReview()) return;
    await Promise.all(this.items().filter((i) => DRAFTABLE.includes(i.state) && !this.up(i.id).ticket).map((i) => this.freshTicket(i.id).catch(() => null)));
  }
  private async freshTicket(id: number): Promise<DraftUploadTicket> {
    const u = this.up(id);
    if (u.ticket && u.ticketAt && Date.now() - u.ticketAt < TICKET_FRESH_MS) return u.ticket;
    const ticket = await this.api.draftUploadTicket(id);
    this.setUp(id, { ticket, ticketAt: Date.now() });
    return ticket;
  }

  unavailableText(reason: 'off' | 'not_set_up' | 'budget') {
    return reason === 'budget'
      ? 'Uploads are paused for a little while. Share a private link below instead.'
      : 'Uploading drafts is not available right now. Share a private link below instead.';
  }

  async pickDraft(i: ContentItem, ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.setUp(i.id, { error: undefined });
    try {
      const ticket = await this.freshTicket(i.id);
      if (!ticket.available) { this.setUp(i.id, { error: this.unavailableText(ticket.reason) }); return; }
      const kind = kindOf(file);
      const problem = draftProblem(file, kind === 'video' ? await videoSeconds(file) : null, ticket.maxMb, ticket.maxSeconds);
      if (problem || !kind) { this.setUp(i.id, { error: problem ?? 'Upload a photo or a video.' }); return; }
      const job = sendDraft(ticket.uploadUrl, kind, ticket.params[kind], file, (pct) => this.setUp(i.id, { progress: pct }));
      this.setUp(i.id, { progress: 0, name: file.name, cancel: job.cancel });
      const fileId = await job.done;
      this.setUp(i.id, { fileId, cancel: undefined });
    } catch (e: any) {
      this.setUp(i.id, { progress: null, name: undefined, cancel: undefined, error: e?.message === 'Upload cancelled.' ? undefined : (e?.message || errText(e)) });
    }
  }
  cancelUpload(id: number) { this.up(id).cancel?.(); }
  /** Drop the uploaded file from this draft (it is replaced by the next upload, or deleted when the draft is sent without it). */
  removeUpload(id: number) { this.setUp(id, { progress: null, fileId: undefined, name: undefined, error: undefined }); }

  /** Loads the signed, watermarked file only when asked: each view costs bandwidth. */
  async watchDraft(i: ContentItem) {
    this.draftViews.update((m) => ({ ...m, [i.id]: 'loading' }));
    try {
      const v = await this.api.draftFile(i.id);
      this.draftViews.update((m) => ({ ...m, [i.id]: v }));
    } catch (e: any) {
      this.draftViews.update((m) => { const { [i.id]: _, ...rest } = m; return rest; });
      this.toast.show(errText(e), 'error', 5000);
    }
  }
  draftView(id: number) { const v = this.draftViews()[id]; return v && v !== 'loading' ? v : null; }
  draftLoading(id: number) { return this.draftViews()[id] === 'loading'; }
  publish(i: ContentItem) {
    const f = this.fv(i.id);
    return this.act(`p${i.id}`, () => this.api.publish(i.id, f.url.trim(), f.screenshot.trim() || undefined, f.note.trim() || undefined), 'Proof sent. Trendors will verify that the post is live.');
  }
  /** Open Viral: how many days each post earns for. */
  earnDays() { return Math.round((Number(this.terms()?.measurement_hours) || 168) / 24); }
  /** Open Viral: the brand may take a post out within a day of it being checked. */
  removeBy(i: ContentItem): Date | null { return i.verified_at ? new Date(new Date(i.verified_at).getTime() + 24 * 3_600_000) : null; }
  canRemoveFromPool(i: ContentItem) {
    const by = this.removeBy(i);
    return !!this.terms()?.results?.pool && i.state === 'verified' && i.fee_state !== 'released' && !!by && by.getTime() > Date.now();
  }
  removeFromPool(i: ContentItem) {
    const why = this.fv(i.id).reason.trim();
    if (!why) { this.toast.show('Say why, so the creator understands.', 'error'); return; }
    return this.act(`rp${i.id}`, () => this.api.removeFromPool(i.id, why), 'Post removed. It earns nothing, and your reason is in its history.');
  }
  approve(i: ContentItem) { return this.act(`a${i.id}`, () => this.api.approve(i.id), 'Content approved. The base fee is paid once the post is verified and still live at the end of the results window.'); }
  revise(i: ContentItem) {
    const note = this.fv(i.id).note.trim();
    if (!note) { this.toast.show('Say what should change.', 'error'); return; }
    return this.act(`r${i.id}`, () => this.api.requestRevision(i.id, note), 'Revision requested.');
  }
  rejectItem(i: ContentItem) {
    const reason = this.fv(i.id).reason.trim();
    if (!reason) { this.toast.show('Give a reason so the creator knows why.', 'error'); return; }
    return this.act(`x${i.id}`, () => this.api.reject(i.id, reason), 'Content rejected.');
  }
  sendMetrics(i: ContentItem) {
    const m = this.mv(i.id);
    if (!m.evidence_url.trim()) { this.toast.show('Add a link or screenshot that shows these results.', 'error'); return; }
    return this.act(`m${i.id}`, () => this.api.submitMetrics(i.id, { ...m, views: +m.views || 0, likes: +m.likes || 0, comments: +m.comments || 0, shares: +m.shares || 0 }), 'Results sent. They count once a reviewer verifies them.')
      .then(() => (this.metrics[i.id] = emptyMetrics()));
  }

  async loadHistory(id: number, force = false) {
    if (!force && this.histories()[id]) return;
    try { this.histories.update((h) => ({ ...h, [id]: [] })); const ev = await this.api.contentHistory(id); this.histories.update((h) => ({ ...h, [id]: ev })); } catch { /* ignore */ }
  }
  /** The brand's latest feedback on an item that was sent back for changes. */
  lastFeedback(i: ContentItem): string | null {
    if (i.state !== 'revision_requested') return null;
    const ev = [...(this.histories()[i.id] ?? [])].reverse().find((h) => h.to_state === 'revision_requested' && h.reason);
    return ev?.reason ?? null;
  }
  /** Why the last published post was not accepted (by Trendors or the platform check), while the creator is asked to publish again. */
  lastPostRejection(i: ContentItem): string | null {
    if (i.state !== 'awaiting_publication') return null;
    const ev = [...(this.histories()[i.id] ?? [])].reverse().find((h) => h.from_state === 'published' && h.to_state === 'awaiting_publication' && h.reason);
    return ev?.reason ?? null;
  }
  toggle(id: number) {
    if (this.openItem() === id) { this.openItem.set(null); return; }
    this.openItem.set(id);
    this.loadHistory(id);
  }

  /* ------------------------------------------------------- collaboration level */

  stop() {
    const who = this.viewer === 'brand' ? 'Work already earned is paid and the rest returns to your campaign.' : 'Work already earned is paid; the rest is released.';
    if (!confirm(`Stop this collaboration? ${who}`)) return;
    return this.act('stop', () => this.api.stop(this.id, this.stopReason.trim() || undefined), 'The collaboration has been stopped.');
  }

  startDispute(target: { itemId?: number; rewardId?: number }) { this.disputeFor = target; this.disputeReason = ''; this.disputeUrl = ''; }
  sendDispute() {
    if (!this.disputeFor || !this.disputeReason.trim()) { this.toast.show('Say what the dispute is about.', 'error'); return; }
    const body = { ...this.disputeFor, reason: this.disputeReason.trim(), url: this.disputeUrl.trim() || undefined };
    return this.act('dispute', () => this.api.openDispute(body), 'Dispute opened. Only the disputed amount is held.').then(() => (this.disputeFor = null));
  }
  addEvidence(d: Dispute) {
    const note = (this.evidenceNote[d.id] ?? '').trim();
    if (!note) return;
    return this.act(`e${d.id}`, () => this.api.addDisputeEvidence(d.id, note), 'Evidence added.').then(() => (this.evidenceNote[d.id] = ''));
  }

  canDispute(i: ContentItem) { return this.isActive() && !['paid', 'disputed', 'released'].includes(i.fee_state) && i.state !== 'cancelled'; }
  hasOpenDispute(i: ContentItem) { return this.disputes().some((d) => d.content_item_id === i.id && d.status === 'open'); }
  windowLeft(i: ContentItem) { return timeLeft(i.window_ends_at); }
  /** The payout check runs hourly; well past its time and still undecided, a person is reading the post. */
  payTimePassed(iso: string | null | undefined) { return !!iso && Date.now() - new Date(iso).getTime() > 2 * 3_600_000; }
  /** A day and more past the payout check: "usually less than a day" would no longer be true. */
  payCheckLate(iso: string | null | undefined) { return !!iso && Date.now() - new Date(iso).getTime() > 26 * 3_600_000; }
  /** The platform reads this post's numbers for us (X), with the latest reading if there is one. */
  reading(i: ContentItem) { return (this.rewards()?.readings ?? []).find((r) => r.itemId === i.id) ?? null; }
  readonly anyOfText = anyOfText;

  itemName(i: ContentItem) {
    // Package campaigns: until it is published, the post may go on any allowed platform.
    const anyOf = this.terms()?.platforms;
    const unpublished = ['awaiting_submission', 'in_review', 'changes_requested', 'awaiting_publication'].includes(String(i.state));
    const where = anyOf && anyOf.length > 1 && unpublished ? anyOfText(anyOf) : platformName(i.platform);
    return `${i.content_type} on ${where}${i.unit > 1 ? ' #' + i.unit : ''}`;
  }
  itemOf(id: number | null) { const i = this.items().find((x) => x.id === id); return i ? this.itemName(i) : 'a reward'; }

  /** The site a pasted link points to ("drive.google.com", "instagram.com"), shown in place of the whole address. */
  siteOf(url: string) {
    try { return new URL(url).hostname.replace(/^(www|m|web|mobile)\./, ''); } catch { return 'the link'; }
  }
}
