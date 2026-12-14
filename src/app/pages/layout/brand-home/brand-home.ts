import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandHome, BrandHomeCampaign, BrandHomeNeed } from '../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { compact, naira } from '../package-campaign/package-format';

/** Where each lifecycle stands, in the brand's words. */
const STAGE: Record<string, { label: string; tone: 'green' | 'amber' | 'blue' | '' }> = {
  draft: { label: 'Draft', tone: 'blue' },
  submitted: { label: 'Sent for review', tone: 'amber' },
  under_review: { label: 'Being reviewed by Trendors', tone: 'amber' },
  awaiting_payment: { label: 'Approved: waiting for payment', tone: 'amber' },
  active: { label: 'Live', tone: 'green' },
  closing: { label: 'Wrapping up', tone: 'amber' },
};

/**
 * A brand's Home. Not the creators' feed (other brands' campaigns and pay are not theirs to browse): the steps only
 * the brand can take, then each open campaign at a glance, and a way to start a new one.
 */
@Component({
  selector: 'app-brand-home',
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './brand-home.html',
  styleUrl: './brand-home.scss',
})
export class BrandHomePage implements OnInit {
  private readonly api = inject(PackageCampaignService);
  readonly home = signal<BrandHome | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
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

  stage(c: BrandHomeCampaign) { return STAGE[c.lifecycle] ?? { label: c.lifecycle, tone: '' as const }; }
  live(c: BrandHomeCampaign) { return c.lifecycle === 'active' || c.lifecycle === 'closing'; }
}
