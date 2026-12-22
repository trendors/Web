import { CommonModule } from '@angular/common';
import { PrivateAmountPipe } from '../../../../core/pipes/private-amount.pipe';
import { Component, computed, input, output } from '@angular/core';
import { CampaignPulse } from '../../../../core/models/package/package.model';
import { compact, naira, nairaShort, platformName } from '../package-format';

/** "17.1%", "0.21%", "<0.01%": enough digits to tell small rates apart. */
function rateText(pct: number) {
  if (pct <= 0) return '0%';
  if (pct < 0.01) return '<0.01%';
  return `${pct < 1 ? pct.toFixed(2) : pct.toFixed(1)}%`;
}

/**
 * The top of a package campaign's page: how far it has reached, how people respond, what a result
 * costs, the best post, the next milestone, and anything waiting on the brand.
 */
@Component({
  selector: 'app-campaign-pulse',
  standalone: true,
  imports: [CommonModule, PrivateAmountPipe],
  templateUrl: './campaign-pulse.html',
  styleUrls: ['../package.shared.scss', './campaign-pulse.scss'],
})
export class CampaignPulsePanel {
  readonly pulse = input.required<CampaignPulse>();
  /** Base fees and bonuses on their way to creators. */
  readonly onTheWay = input(0);
  /** When the next bonus is decided, as "3 days". */
  readonly nextCheck = input('');
  /** Trendors picks the creators: applications and offers are not the brand's to answer. */
  readonly managed = input(false);
  /** Go to the tab that holds what needs the brand. */
  readonly openTab = output<'creators'>();

  readonly compact = compact;
  readonly naira = naira;
  readonly nairaShort = nairaShort;
  readonly platformName = platformName;

  readonly started = computed(() => this.pulse().posts.live > 0);

  /** Funded money split into paid, held for creators and still free, as bar widths. */
  readonly budget = computed(() => {
    const m = this.pulse().money;
    if (!m || m.funded <= 0) return null;
    const pct = (n: number) => Math.max(0, Math.min(100, (n / m.funded) * 100));
    const held = m.reserved + m.bonusPool;
    return { paid: pct(m.paidToCreators), held: pct(held), free: pct(m.available), heldAmount: held, usedPct: Math.round(pct(m.paidToCreators + held)) };
  });

  /** Likes, comments and shares, each with its count, what one has cost, and how often viewers did it. Null before anything is live, or from a server that does not send the split. */
  readonly reactions = computed(() => {
    const p = this.pulse();
    const r = p.reach;
    if (!this.started() || r.likes == null) return null;
    const rate = (n: number) => (r.views > 0 ? rateText((n / r.views) * 100) : null);
    const m = p.money;
    return [
      { icon: '❤️', label: 'Likes', count: r.likes, cost: m?.costPerLike ?? null, rate: rate(r.likes) },
      { icon: '💬', label: 'Comments', count: r.comments ?? 0, cost: m?.costPerComment ?? null, rate: rate(r.comments ?? 0) },
      { icon: '↗️', label: 'Shares', count: r.shares ?? 0, cost: m?.costPerShare ?? null, rate: rate(r.shares ?? 0) },
    ];
  });

  readonly needs = computed(() => {
    const n = this.pulse().needsYou;
    const out: string[] = [];
    if (n.draftsToReview) out.push(`${n.draftsToReview} draft${n.draftsToReview === 1 ? '' : 's'} to review`);
    if (!this.managed()) {
      if (n.applicants) out.push(`${n.applicants} application${n.applicants === 1 ? '' : 's'} to answer`);
      if (n.offersWaiting) out.push(`${n.offersWaiting} offer${n.offersWaiting === 1 ? '' : 's'} waiting on creators`);
    }
    return out;
  });

  metricName(metric: string, n: number) {
    if (metric === 'views') return `${compact(n)} views`;
    if (metric === 'engagement') return `${compact(n)} engagements`;
    if (metric === 'verified_posts') return `${n} live posts`;
    return 'a trending post';
  }

  /** "2h ago", "3 days ago". */
  ago(iso: string | null) {
    if (!iso) return '';
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 60) return mins <= 1 ? 'just now' : `${mins} min ago`;
    const h = Math.round(mins / 60);
    if (h < 48) return `${h}h ago`;
    return `${Math.round(h / 24)} days ago`;
  }
}
