import { CampaignMaterialsView } from './campaign-materials/campaign-materials';
import { CampaignBriefView, hasBrief } from './campaign-brief/campaign-brief';
import { PrivateAmountPipe } from '../../../core/pipes/private-amount.pipe';
import { PlatformSettingsService } from '../../../core/services/settings/platform-settings.service';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../components/toast/toast.service';
import { Check, Discover, DiscoverRow, MyCollab, MyWork, OfferTerms } from '../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { errText, label, naira, platformName, platformsText, timeLeft, tone, anyOfText, checkMark } from './package-format';
import { ApplicationsInvites } from '../applications-invites/applications-invites';
import { CampaignTermsPanel } from './campaign-terms/campaign-terms';
import { PendingInvitesService } from '../../../core/services/invitation/pending-invites.service';

/** Find campaigns is its own view; My work is split by stage. */
type Tab = 'discover' | 'requests' | 'progress' | 'done';
const TABS: readonly Tab[] = ['discover', 'requests', 'progress', 'done'];
/** Campaigns shown at a time in Find campaigns. */
const PAGE = 10;

/**
 * A creator's side of campaigns. Find campaigns ranks opportunities by fit (with the
 * reason shown for any that are not open to them). My work keeps every deal on one
 * page, by stage: Requests (offers to answer, applications waiting, and older
 * campaigns' invites), In progress, and Done. Applying is not being selected, and an
 * offer is not a commitment until it is accepted.
 */
@Component({
  selector: 'app-opportunities',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ApplicationsInvites, CampaignTermsPanel, CampaignBriefView, CampaignMaterialsView, PrivateAmountPipe],
  templateUrl: './opportunities.html',
  styleUrl: './package.shared.scss',
})
export class Opportunities implements OnInit {
  readonly hasBrief = hasBrief;
  private readonly api = inject(PackageCampaignService);
  private readonly toast = inject(ToastService);
  private readonly platform = inject(PlatformSettingsService);
  readonly autoAssign = this.platform.autoAssign;
  readonly offerHours = this.platform.offerHours;

  readonly label = label;
  readonly tone = tone;
  readonly naira = naira;
  readonly platformsText = platformsText;
  readonly checkMark = checkMark;

  readonly tab = signal<Tab>('discover');
  readonly loading = signal(true);
  readonly busy = signal<string | null>(null);
  readonly error = signal('');
  readonly found = signal<Discover | null>(null);
  /** The creator is at the limit of campaigns in progress: they can look, but not apply, until one finishes. */
  readonly atLimit = computed(() => this.found()?.atLimit ?? null);
  readonly mine = signal<MyCollab[]>([]);
  /** How many campaigns Find campaigns shows; "Show more" adds a page. */
  readonly shown = signal(PAGE);
  /**
   * Every open campaign, closest match first: full matches by fit, then near misses (fewest unmet
   * preferences, then fit), then ones the creator cannot apply to yet (e.g. no connected account).
   */
  readonly ranked = computed<DiscoverRow[]>(() => {
    const d = this.found();
    if (!d) return [];
    const missed = (r: DiscoverRow) => r.evaluation.checks.filter((c) => !c.passed && !c.preference).length;
    const near = (d.ineligible ?? []).filter((r) => !r.blockedBy).sort((a, b) => missed(a) - missed(b) || b.evaluation.score - a.evaluation.score || b.campaignId - a.campaignId);
    const blocked = (d.ineligible ?? []).filter((r) => !!r.blockedBy).sort((a, b) => b.evaluation.score - a.evaluation.score || b.campaignId - a.campaignId);
    return [...d.eligible, ...near, ...blocked];
  });
  readonly shownCampaigns = computed(() => this.ranked().slice(0, this.shown()));
  readonly moreCampaigns = computed(() => Math.max(0, this.ranked().length - this.shown()));
  readonly nextBatch = computed(() => Math.min(PAGE, this.moreCampaigns()));
  showMore() { this.shown.update((n) => n + PAGE); }
  /** The campaign a link asked for. */
  readonly focusId = signal<number | null>(null);
  readonly work$ = signal<MyWork | null>(null);
  readonly showAllNeeds = signal(false);
  /** Set after the first load so a reload never yanks the creator off the tab they chose. */
  private opened = false;
  pitches: Record<number, string> = {};
  declineReason: Record<number, string> = {};

  private readonly pendingInvites = inject(PendingInvitesService);
  /** Older campaigns' invites and applications; the section is hidden while there are none. */
  readonly legacyItems = signal<number | null>(null);
  /** Set by a My work link (?tab=mine): open Requests if anything is waiting, otherwise In progress. */
  private pickStage = false;
  /** Requests waiting on the creator: offers to answer and older campaigns' invites. */
  readonly toAnswer = computed(() => this.offers().length + this.pendingInvites.legacy());
  readonly onMyWork = computed(() => this.tab() !== 'discover');
  /** Each stage loads its own share of the older campaigns, so forget the last stage's count when switching. */
  private readonly resetLegacy = effect(() => { this.tab(); this.legacyItems.set(null); });

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit() {
    // A sidebar link or a notification can ask for a tab; it wins over the "open on My work if something needs you" default.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      // A link to one campaign (the feed's "View terms"): open it, even when it doesn't fully match the creator.
      const id = Number(q.get('campaign'));
      this.focusId.set(Number.isInteger(id) && id > 0 ? id : null);
      if (this.focusId()) this.revealFocus();
      const t = q.get('tab');
      if (t === 'mine') { this.pickStage = true; this.opened = true; this.tab.set(this.stageToOpen()); }
      else if (TABS.includes(t as Tab)) { this.pickStage = false; this.tab.set(t as Tab); this.opened = true; }
    });
    this.reload();
  }

  async reload() {
    try {
      const [d, m, w] = await Promise.all([this.api.discover(true), this.api.mine(), this.api.myWork().catch(() => null)]);
      this.found.set(d);
      this.mine.set(m);
      this.work$.set(w);
      this.error.set('');
      if (this.pickStage || (!this.opened && (this.hasRequests() || (w?.needsYou.length ?? 0) > 0))) this.tab.set(this.stageToOpen());
      this.pickStage = false;
      this.opened = true;
      this.revealFocus();
    } catch (e: any) {
      this.error.set(errText(e, 'Could not load opportunities.'));
    } finally {
      this.loading.set(false);
    }
  }

  private async act(key: string, fn: () => Promise<unknown>, done: string) {
    this.busy.set(key);
    try { await fn(); this.toast.show(done, 'success'); this.pendingInvites.refresh(); await this.reload(); }
    catch (e: any) { this.toast.show(errText(e), 'error', 5000); }
    finally { this.busy.set(null); }
  }

  /** First come, first served: take a place now and go straight to the work. */
  async join(r: DiscoverRow) {
    this.busy.set(`jn${r.campaignId}`);
    try {
      const c = await this.api.join(r.campaignId);
      const days = r.join?.postWithinDays;
      this.toast.show(days ? `You're in. Send your ${this.postWord(r)} within ${days} day${days === 1 ? '' : 's'} to keep your place.` : "You're in.", 'success', 6000);
      this.pendingInvites.refresh();
      await this.router.navigate(['/home/collaboration', c.id]);
    } catch (e: any) {
      this.toast.show(errText(e), 'error', 5000);
      await this.reload();
    } finally { this.busy.set(null); }
  }
  /** What the creator sends first: a draft when the brand reviews drafts (product campaigns), otherwise the post. */
  postWord(r: DiscoverRow) { return r.brief?.type === 'sound' ? 'post' : 'draft'; }

  apply(r: DiscoverRow) {
    const outside = !r.evaluation.eligible;
    return this.act(`ap${r.campaignId}`, () => this.api.apply(r.campaignId, (this.pitches[r.campaignId] ?? '').trim() || undefined),
      outside ? 'Application sent. The brand will see which preferences you miss, and decide.' : 'Application sent. The brand will decide; nothing is reserved yet.');
  }

  /** The checks to explain. Without an account on the platform there is no follower count either; saying so twice is noise. */
  whyChecks(r: DiscoverRow) {
    return this.blockedByPlatform(r) ? r.evaluation.checks.filter((c) => c.key !== 'followers') : r.evaluation.checks;
  }

  /**
   * A button for a check the creator can fix by filling in their profile, or null. Only for missing
   * details: a real mismatch (other niches, another country) gets no button, so nobody is nudged to
   * claim a niche or place just to qualify. A missing account is handled by "Connect an account".
   */
  fixFor(c: Check): { label: string; tab: 'niches' } | null {
    if (c.passed || !c.unset) return null;
    if (c.key === 'niche') return { label: 'Add your niches', tab: 'niches' };
    if (c.key === 'audience_location') return { label: 'Add audience locations', tab: 'niches' };
    return null;
  }

  blockedByPlatform(r: DiscoverRow) { return r.evaluation.checks.some((c) => c.key === 'platform' && !c.passed); }

  /** Show the linked campaign: show enough of the list to include it, then scroll to it. */
  private revealFocus() {
    const id = this.focusId();
    if (!id || !this.found()) return;
    const at = this.ranked().findIndex((r) => r.campaignId === id);
    if (at >= this.shown()) this.shown.set(Math.ceil((at + 1) / PAGE) * PAGE);
    setTimeout(() => document.getElementById(`campaign-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }
  accept(c: MyCollab) {
    // Accepting fixes the terms, so say what they are before the creator commits, even when the details are folded.
    const o = c.offer;
    const sum = o ? `\n\n${this.offerLine(o)}${o.due_date ? `\nDue ${new Date(o.due_date).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}` : '';
    if (!confirm(`Accept ${c.campaign}?${sum}\n\nOnce you accept, these terms are fixed.`)) return;
    return this.act(`ac${c.id}`, () => this.api.accept(c.id), 'You are in. The terms you accepted are now fixed.');
  }
  decline(c: MyCollab) { return this.act(`de${c.id}`, () => this.api.decline(c.id, (this.declineReason[c.id] ?? '').trim() || undefined), 'Offer declined.'); }
  withdraw(c: MyCollab) { return this.act(`wd${c.id}`, () => this.api.withdraw(c.id), 'Application withdrawn.'); }

  needs() { const all = this.work$()?.needsYou ?? []; return this.showAllNeeds() ? all : all.slice(0, 5); }
  moreNeeds() { return Math.max(0, (this.work$()?.needsYou.length ?? 0) - 5); }
  /** How many to-dos a campaign has, for its row under Your campaigns. */
  tasksFor(collaborationId: number) { return (this.work$()?.needsYou ?? []).filter((n) => n.collaborationId === collaborationId && n.kind !== 'offer').length; }
  needLink(n: { collaborationId: number; kind: string }) { return n.kind === 'offer' ? null : ['/home/collaboration', n.collaborationId]; }
  hasEarnings() { const e = this.work$()?.earnings; return !!e && (e.basePaid + e.baseComing + e.bonusPaid + e.bonusWaiting) > 0; }
  windowText(o: { measurement_hours?: number | null; measurement_days: number | null }) {
    const h = o.measurement_hours;
    if (h) return h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hour${h === 1 ? '' : 's'}`;
    return `${o.measurement_days} day${o.measurement_days === 1 ? '' : 's'}`;
  }
  /** Offers waiting for an answer, the one expiring soonest first. */
  offers() {
    const at = (c: MyCollab) => (c.offerExpiresAt ? new Date(c.offerExpiresAt).getTime() : Number.MAX_SAFE_INTEGER);
    return this.mine().filter((c) => c.state === 'invited' || c.state === 'selected').sort((a, b) => at(a) - at(b) || a.id - b.id);
  }

  /** Offers whose full terms are unfolded. */
  readonly expanded = signal<ReadonlySet<number>>(new Set());
  /** Briefs opened so far: their photos and videos load then, not for every card on the list. */
  readonly briefsOpen = signal<ReadonlySet<number>>(new Set());
  briefOpened(campaignId: number) { if (!this.briefsOpen().has(campaignId)) this.briefsOpen.update((s) => new Set(s).add(campaignId)); }
  toggleTerms(id: number) {
    const next = new Set(this.expanded());
    next.has(id) ? next.delete(id) : next.add(id);
    this.expanded.set(next);
  }

  readonly anyOfText = anyOfText;

  /** What decides an offer, on one line: pay, rewards, what to post and where. */
  offerLine(o: OfferTerms): string {
    const posts = (o.lines ?? []).reduce((t, l) => t + (Number(l.quantity) || 0), 0);
    const where = o.platforms && o.platforms.length > 1 ? anyOfText(o.platforms) : [...new Set((o.lines ?? []).map((l) => platformName(l.platform)))].join(' and ');
    const r = o.results;
    const parts = r
      ? [`${naira(o.base_fee_total)} once your video reaches ${Number(r.reach_line_views).toLocaleString()} views`, `plus ${naira(r.per_1k_views)} per 1,000 views, up to ${naira(Number(o.base_fee_total) + Number(o.reward_allocation))}`]
      : [`${naira(o.base_fee_total)} base`];
    if (!r && Number(o.reward_allocation) > 0) parts.push(`up to ${naira(o.reward_allocation)} in rewards`);
    if (posts) parts.push(`${posts} post${posts === 1 ? '' : 's'}${where ? ' on ' + where : ''}`);
    return parts.join(' · ');
  }

  /** Time left to answer, and how urgent that is: red inside a day, amber inside two. */
  respondBy(c: MyCollab): { text: string; tone: '' | 'amber' | 'red' } | null {
    if (!c.offerExpiresAt) return null;
    const ms = new Date(c.offerExpiresAt).getTime() - Date.now();
    if (ms <= 0) return { text: 'Expired', tone: 'red' };
    const days = Math.floor(ms / 86_400_000);
    const text = days >= 2 ? `${days} days left` : timeLeft(c.offerExpiresAt);
    return { text, tone: ms < 86_400_000 ? 'red' : ms < 2 * 86_400_000 ? 'amber' : '' };
  }

  /** "today", "yesterday", "3 days ago". */
  ago(iso: string | null | undefined): string {
    if (!iso) return '';
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  }
  work() { return this.mine().filter((c) => c.state === 'active'); }
  pending() { return this.mine().filter((c) => c.state === 'applied'); }
  done() { return this.mine().filter((c) => !['invited', 'selected', 'active', 'applied'].includes(c.state)); }
  private hasRequests() { return this.offers().length > 0 || this.pending().length > 0 || this.pendingInvites.legacy() > 0; }
  /** Which stage a My work link opens: anything waiting for an answer first. */
  private stageToOpen(): Tab { return this.hasRequests() ? 'requests' : 'progress'; }
  openOffers() { this.tab.set('requests'); }

}
