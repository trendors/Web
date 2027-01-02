import { CampaignMaterialsView } from './campaign-materials/campaign-materials';
import { PlatformSettingsService } from '../../../core/services/settings/platform-settings.service';
import { PrivateAmountPipe } from '../../../core/pipes/private-amount.pipe';
import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../components/toast/toast.service';
import { CampaignPulse, CreatorMatch, CreatorSearch, Matches, MyWork, PlanSummary, RosterRow, Transition } from '../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { compact, errText, label, naira, platformName, timeLeft, tone, checkMark } from './package-format';
import { CreatorSummaryPanel } from './creator-summary/creator-summary';
import { CampaignPulsePanel } from './campaign-pulse/campaign-pulse';

type Tab = 'creators' | 'find' | 'terms' | 'history' | 'report';

/**
 * One package campaign, from the brand's side: its state and payment, the
 * creators who applied or were invited, matching creators to invite, and the
 * final report once it has settled.
 */
@Component({
  selector: 'app-plan-manage',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CreatorSummaryPanel, CampaignPulsePanel, CampaignMaterialsView, PrivateAmountPipe],
  templateUrl: './plan-manage.html',
  styleUrl: './package.shared.scss',
})
export class PlanManage implements OnInit {
  private readonly api = inject(PackageCampaignService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly platform = inject(PlatformSettingsService);
  /** Trendors assigns creators: no searching or picking; the brand can ask for a different creator. */
  readonly autoAssign = this.platform.autoAssign;
  readonly swapsPerPlace = this.platform.swapsPerPlace;
  readonly offerHours = this.platform.offerHours;

  readonly label = label;
  readonly checkMark = checkMark;
  readonly tone = tone;
  readonly naira = naira;
  /** Share of the pool, for the bar (0 to 100). */
  pct(part: number, total: number) { return total > 0 ? Math.min(100, (part / total) * 100) : 0; }

  readonly id = Number(this.route.snapshot.paramMap.get('id'));
  readonly s = signal<PlanSummary | null>(null);
  readonly roster = signal<RosterRow[]>([]);
  readonly matches = signal<Matches | null>(null);
  /** Looking for a particular creator, whether or not they pass the filters. */
  searchText = '';
  readonly search = signal<CreatorSearch | null>(null);
  /** The creator whose profile is open. */
  readonly viewing = signal<number | null>(null);
  readonly compact = compact;
  readonly platformName = platformName;
  readonly history = signal<Transition[]>([]);
  readonly money = signal<MyWork['earnings'] | null>(null);
  /** The campaign at a glance; the page still works if it cannot be loaded. */
  readonly pulse = signal<CampaignPulse | null>(null);
  readonly report = signal<Record<string, any> | null>(null);
  readonly tab = signal<Tab>('creators');
  readonly loading = signal(true);
  readonly busy = signal<string | null>(null);
  readonly payStep = signal('');
  readonly error = signal('');

  /** What a creator can earn above the base fee: the milestones add up to this. */
  /** The most a creator can earn on top of the base fee. Set by the package (admin); the brand cannot change it. */
  readonly packageBonus = computed(() => (this.s()?.rewards.milestones ?? []).reduce((t, m) => t + Number(m.amount), 0));

  readonly applicants = computed(() => this.roster().filter((r) => r.state === 'applied'));
  readonly offers = computed(() => this.roster().filter((r) => r.state === 'invited' || r.state === 'selected'));
  /** Who fills a place: working, finished, or left after their post went live (they delivered). */
  readonly working = computed(() => this.roster().filter((r) => r.state === 'active' || r.state === 'completed' || !!r.deliveredBeforeLeaving));
  readonly others = computed(() => this.roster().filter((r) => !['applied', 'invited', 'selected', 'active', 'completed'].includes(r.state) && !r.deliveredBeforeLeaving));
  readonly live = computed(() => ['active', 'closing', 'disputed'].includes(this.s()?.lifecycle ?? ''));

  ngOnInit() { this.reload(); }

  async reload() {
    try {
      const s = await this.api.review(this.id);
      this.s.set(s);
      this.error.set('');
      this.history.set(await this.api.history(this.id));
      if (s.lifecycle !== 'draft' && s.lifecycle !== 'cancelled') this.roster.set(await this.api.roster(this.id));
      if (['active', 'closing', 'disputed', 'completed'].includes(s.lifecycle)) {
        const [money, pulse] = await Promise.all([this.api.money(this.id), this.api.pulse(this.id).catch(() => null)]);
        this.money.set(money);
        this.pulse.set(pulse);
      }
      if (s.lifecycle === 'completed') { this.report.set(await this.api.report(this.id)); }
    } catch (e: any) {
      this.error.set(errText(e, 'Could not load this campaign.'));
    } finally {
      this.loading.set(false);
    }
  }

  paidOut() { const m = this.money(); return m ? m.basePaid + m.bonusPaid : 0; }
  onTheWay() { const m = this.money(); return m ? m.baseComing + m.bonusWaiting : 0; }
  nextCheck() { const d = this.money()?.nextBonusCheck; return d ? timeLeft(d).replace(' left', '') : ''; }

  windowText(): string {
    const m = this.s()?.measurement;
    if (m?.hours) return m.hours % 24 === 0 ? `${m.hours / 24} day${m.hours === 24 ? '' : 's'}` : `${m.hours} hours`;
    return `${m?.days ?? 30} days`;
  }

  private async run<T>(key: string, fn: () => Promise<T>, done?: string) {
    this.busy.set(key);
    try {
      const r = await fn();
      if (done) this.toast.show(done, 'success');
      await this.reload();
      return r;
    } catch (e: any) {
      this.toast.show(errText(e), 'error', 5000);
      return undefined;
    } finally {
      this.busy.set(null);
    }
  }

  /* ---------------------------------------------------------------- money */

  async pay() {
    this.busy.set('pay');
    try {
      const outcome = await this.api.pay(this.id, (st) => this.payStep.set(st === 'starting' ? 'Starting payment…' : st === 'card' ? 'Waiting for your card payment…' : 'Confirming payment…'));
      if (outcome === 'paid') this.toast.show('Payment received. Your campaign is live.', 'success');
      else if (outcome === 'pending') this.toast.show('Your payment is being confirmed. We will notify you when the campaign is live.', 'info', 6000);
      await this.reload();
    } catch (e: any) {
      this.toast.show(errText(e, 'The payment could not be started.'), 'error');
    } finally {
      this.busy.set(null);
      this.payStep.set('');
    }
  }

  cancel() {
    if (!confirm('Cancel this campaign? Nothing has been paid out yet, so no money moves.')) return;
    return this.run('cancel', () => this.api.cancel(this.id, 'cancelled by the brand'), 'Campaign cancelled.');
  }

  close() {
    if (!confirm('Stop taking creators and wind this campaign down? Work already earned is paid; unused money is returned to you once everything is settled.')) return;
    return this.run('close', () => this.api.close(this.id), 'The campaign is closing.');
  }

  /* ------------------------------------------------------------- creators */

  select(r: RosterRow) { return this.run(`sel${r.id}`, () => this.api.select(r.id), `${r.name} has been sent an offer.`); }
  notSelected(r: RosterRow) { return this.run(`ns${r.id}`, () => this.api.notSelected(r.id), 'Marked as not selected.'); }
  setUnclaimed(mode: 'return' | 'reopen') {
    if ((this.s()?.unclaimedBonus ?? 'return') === mode) return;
    return this.run('unclaimed', () => this.api.setUnclaimedBonus(this.id, mode),
      mode === 'reopen' ? 'Unearned bonuses will open places for more creators.' : 'Unearned bonuses will go back to your wallet.');
  }
  initial(name: string) { return (name || '?').trim().charAt(0).toUpperCase() || '?'; }

  /** A working creator's step, in the brand's words, and how it reads (needs you, late, waiting, done). */
  stepText(r: RosterRow): { text: string; tone: 'you' | 'late' | 'wait' | 'ok' } | null {
    const p = r.progress;
    if (!p) return r.state === 'completed' ? { text: 'Finished', tone: 'ok' } : null;
    const on = p.platform ? ` on ${platformName(p.platform)}` : '';
    const day = p.date ? new Date(p.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
    switch (p.step) {
      case 'review': return { text: 'Draft ready for you to review', tone: 'you' };
      case 'draft_overdue': return { text: `Draft overdue since ${day}`, tone: 'late' };
      case 'drafting': return { text: day ? `Working on the draft · due ${day}` : 'Working on the draft', tone: 'wait' };
      case 'changes': return { text: 'Making the changes you asked for', tone: 'wait' };
      case 'posting': return { text: 'Draft approved · posting next', tone: 'wait' };
      case 'checking': return { text: `Posted${on} · Trendors is checking the post`, tone: 'wait' };
      case 'not_accepted': return { text: 'Post not accepted · posting again', tone: 'late' };
      case 'live': return { text: day ? `Live${on} · results counted until ${day}` : `Live${on}`, tone: 'ok' };
      case 'done': return { text: `Live${on} · results counted`, tone: 'ok' };
      default: return { text: 'Just joined', tone: 'wait' };
    }
  }

  swap(r: RosterRow) {
    if (!confirm(`Ask Trendors for a different creator instead of ${r.name}? This uses one of your swaps, and the place is offered to someone else.`)) return;
    return this.run(`sw${r.id}`, () => this.api.swap(r.id), `${r.name} has been replaced. Trendors is offering the place to another creator.`);
  }
  cancelOffer(r: RosterRow) { return this.run(`co${r.id}`, () => this.api.cancelOffer(r.id), 'Offer withdrawn.'); }

  async openFind() {
    this.tab.set('find');
    if (this.matches()) return;
    this.busy.set('matches');
    try { this.matches.set(await this.api.matches(this.id)); }
    catch (e: any) { this.toast.show(errText(e), 'error'); }
    finally { this.busy.set(null); }
  }

  invite(userId: number, name: string) {
    return this.run(`inv${userId}`, async () => {
      await this.api.invite(this.id, userId);
      this.matches.set(await this.api.matches(this.id));
      this.viewing.set(null);
    }, `${name} has been invited.`);
  }

  async findCreator() {
    const q = this.searchText.trim().replace(/^@+/, '');
    if (q.length < 2) { this.toast.show('Type at least 2 characters of a name or handle.', 'info'); return; }
    this.busy.set('search');
    try { this.search.set(await this.api.searchCreators(this.id, q)); }
    catch (e: any) { this.toast.show(errText(e), 'error'); }
    finally { this.busy.set(null); }
  }

  clearSearch() { this.searchText = ''; this.search.set(null); }

  /** The biggest few accounts, for a card. The profile shows them all. */
  topAccounts(x: CreatorMatch) { return (x.accounts ?? []).slice(0, 3); }

  already(userId: number) { return this.roster().some((r) => r.userId === userId); }

  excluded(): { key: string; n: number }[] {
    return Object.entries(this.matches()?.excludedBy ?? {}).map(([key, n]) => ({ key: key.replace(/_/g, ' '), n }));
  }

  reportRows() {
    const r = this.report();
    if (!r) return [];
    return [
      ['Funded', r['funded']], ['Base fees paid', r['baseFeesPaid']], ['Rewards paid', r['rewardsPaid']], ['Campaign bonus paid', r['campaignBonusPaid']],
      ['Service fee charged', r['serviceFeeCharged']], ['Service fee earned', r['serviceFeeEarned']], ['Service fee returned', r['serviceFeeReturned']],
      ['Unused budget returned', r['unusedBudgetReturned']], ['Total returned to you', r['totalReturnedToBrand']],
    ] as [string, number][];
  }
}
