import { DatePipe } from '@angular/common';
import { PrivateAmountPipe } from '../../../core/pipes/private-amount.pipe';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandHome, BrandHomeCampaign, BrandHomeNeed } from '../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { compact, naira } from '../package-campaign/package-format';
import { campaignPhase } from '../../../core/utils/campaign-phase';

/** Where each lifecycle stands, in the brand's words. */
const STAGE: Record<string, { label: string; tone: 'green' | 'amber' | 'blue' | '' }> = {
  draft: { label: 'Draft', tone: 'blue' },
  submitted: { label: 'Sent for review', tone: 'amber' },
  under_review: { label: 'Being reviewed by Trendors', tone: 'amber' },
  awaiting_payment: { label: 'Approved: waiting for payment', tone: 'amber' },
  active: { label: 'Live', tone: 'green' },
  closing: { label: 'Wrapping up', tone: 'amber' },
};

/** How many of each list Home shows before "Show more" / "See all". */
export const HOME_LIMIT = 3;
/** Live campaigns first (they have numbers to watch), then those waiting on a step, newest first within each. */
const ORDER: Record<string, number> = { active: 0, closing: 1, awaiting_payment: 2, draft: 3, under_review: 4, submitted: 5 };

/**
 * A brand's Home. Not the creators' feed (other brands' campaigns and pay are not theirs to browse): the steps only
 * the brand can take, then each open campaign at a glance, and a way to start a new one.
 */
@Component({
  selector: 'app-brand-home',
  standalone: true,
  imports: [DatePipe, RouterLink, PrivateAmountPipe],
  templateUrl: './brand-home.html',
  styleUrl: './brand-home.scss',
})
export class BrandHomePage implements OnInit {
  private readonly api = inject(PackageCampaignService);
  readonly home = signal<BrandHome | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly showAllNeeds = signal(false);
  readonly needs = computed(() => { const all = this.home()?.needsYou ?? []; return this.showAllNeeds() ? all : all.slice(0, HOME_LIMIT); });
  readonly moreNeeds = computed(() => Math.max(0, (this.home()?.needsYou.length ?? 0) - HOME_LIMIT));
  readonly campaigns = computed(() => [...(this.home()?.campaigns ?? [])]
    .sort((a, b) => (ORDER[a.lifecycle] ?? 9) - (ORDER[b.lifecycle] ?? 9) || b.campaignId - a.campaignId)
    .slice(0, HOME_LIMIT));
  readonly totalCampaigns = computed(() => this.home()?.campaigns.length ?? 0);
  /** "Open" is wider than "live": it also covers drafts and campaigns waiting for review or payment. */
  readonly hasDrafts = computed(() => (this.home()?.campaigns ?? []).some((c) => c.lifecycle === 'draft'));
  readonly compact = compact;
  readonly naira = naira;

  ngOnInit() { void this.load(); }

  async load() {
    this.loading.set(true);
    this.failed.set(false);
    try {
      this.home.set(await this.api.brandHome());
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** Where a to-do takes the brand: the edit form for a draft, the campaign page for everything else. */
  needLink(n: BrandHomeNeed): (string | number)[] {
    return n.kind === 'finish' ? ['/home/plan', n.campaignId, 'edit'] : ['/home/plan', n.campaignId];
  }

  /** Past its end date, even if the hourly job has not moved it to closing yet. */
  ended(c: BrandHomeCampaign) { return campaignPhase({ end_date: c.endDate }) === 'ended'; }
  stage(c: BrandHomeCampaign) {
    if (c.lifecycle === 'active' && this.ended(c)) return STAGE['closing'];
    return STAGE[c.lifecycle] ?? { label: c.lifecycle, tone: '' as const };
  }
  live(c: BrandHomeCampaign) { return c.lifecycle === 'active' || c.lifecycle === 'closing'; }
}
