import { DatePipe } from '@angular/common';
import { PrivateAmountPipe } from '../../../core/pipes/private-amount.pipe';
import { HideAmountsButton } from '../../../components/hide-amounts-button/hide-amounts-button';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CreatorHome, CreatorHomeAccount, Need } from '../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { NichesService } from '../../../core/services/creator/niches.service';
import { compact, naira, platformName } from '../package-campaign/package-format';

/** How many to-dos Home shows before "See all in My work". */
export const HOME_LIMIT = 3;
const ICON: Record<string, string> = { twitter: 'ti-brand-x', x: 'ti-brand-x', instagram: 'ti-brand-instagram', facebook: 'ti-brand-facebook', tiktok: 'ti-brand-tiktok', youtube: 'ti-brand-youtube', linkedin: 'ti-brand-linkedin' };

/**
 * A creator's Home: what needs them now, their money in plain stages, the accounts brands are matched on, and their
 * track record. The campaign feed lives under Explore. The lists themselves stay in My work; Home links into them.
 */
@Component({
  selector: 'app-creator-home',
  standalone: true,
  imports: [DatePipe, RouterLink, PrivateAmountPipe, HideAmountsButton],
  templateUrl: './creator-home.html',
  styleUrls: ['../brand-home/brand-home.scss', './creator-home.scss'],
})
export class CreatorHomePage implements OnInit {
  private readonly api = inject(PackageCampaignService);
  private readonly nichesApi = inject(NichesService);
  /**
   * Niches are what campaigns match creators on: with none, no offer can come. Null until read; a failed read
   * shows nothing rather than a wrong nudge.
   */
  readonly nichesCount = signal<number | null>(null);
  readonly needsNiches = computed(() => this.nichesCount() === 0);
  /** Everything in Needs you: campaign to-dos plus setting up niches. */
  readonly needsTotal = computed(() => (this.home()?.needsYou.length ?? 0) + (this.needsNiches() ? 1 : 0));
  readonly home = signal<CreatorHome | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly needs = computed(() => (this.home()?.needsYou ?? []).slice(0, HOME_LIMIT));
  readonly moreNeeds = computed(() => Math.max(0, (this.home()?.needsYou.length ?? 0) - HOME_LIMIT));
  readonly compact = compact;
  readonly naira = naira;
  readonly platformName = platformName;

  ngOnInit() { void this.load(); }

  async load() {
    this.loading.set(true);
    this.failed.set(false);
    void this.nichesApi.load().then((n) => this.nichesCount.set(n.niches.length), () => undefined);
    try {
      this.home.set(await this.api.creatorHome());
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** Offers are answered in Requests; everything else is on the collaboration page. */
  needLink(n: Need): { link: (string | number)[]; query: Record<string, string> } {
    return n.kind === 'offer' ? { link: ['/home/opportunities'], query: { tab: 'requests' } } : { link: ['/home/collaboration', n.collaborationId], query: { as: 'creator' } };
  }
  icon(p: string) { return ICON[p] ?? 'ti-world'; }
  /** "3.2k followers · usually 900 views", leaving out what has not been read yet. */
  accountLine(a: CreatorHomeAccount) {
    const parts = [a.followers != null ? `${compact(a.followers)} followers` : null, a.usualViews != null ? `usually ${compact(a.usualViews)} views` : null];
    return parts.filter(Boolean).join(' · ') || 'Numbers not read yet';
  }
}
