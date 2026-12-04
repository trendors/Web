import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { NichesService } from '../../core/services/creator/niches.service';
import { PackageCampaignService } from '../../core/services/package/package-campaign.service';
import { ActiveProfileService } from '../../core/services/activeprofile.service';
import { selectCurrentUser } from '../../store/auth/sharedState/auth.selector';
import { allDone, BrandFacts, brandSteps, creatorSteps, CreatorFacts, Step } from './get-started.logic';
import { ProfileSummaryService } from '../../core/services/profile-summary/profile-summary.service';
import { CampaignService } from '../../core/services/campaign/campaign.service';
import { WalletService } from '../../core/services/wallet/wallet.service';
import { firstValueFrom } from 'rxjs';

const dismissKey = (userId: unknown, role: string) => `getStarted:${userId}:${role}`;

/** A quiet "what to do first" card. It goes away for good once every step is done, or when the person hides it. */
@Component({
  selector: 'app-get-started',
  imports: [RouterLink],
  styleUrl: './get-started.scss',
  template: `
    @if (visible()) {
      <section class="gs ui-card" aria-label="Get started">
        <header class="gs__head">
          <div>
            <h2 class="gs__title">{{ role() === 'creative' ? 'Get set up to earn' : 'Get started' }}</h2>
            <p class="gs__sub">{{ remaining() }} {{ remaining() === 1 ? 'step' : 'steps' }} left</p>
          </div>
          <button type="button" class="gs__hide" (click)="hide()">Hide</button>
        </header>
        <ol class="gs__steps">
          @for (s of steps(); track s.id) {
            <li class="gs__step" [class.gs__step--done]="s.done">
              <span class="gs__tick" aria-hidden="true">{{ s.done ? '✓' : '' }}</span>
              <a class="gs__body" [routerLink]="s.link" [queryParams]="s.query">
                <span class="gs__name">{{ s.title }}<span class="sr-only">{{ s.done ? ' (done)' : '' }}</span></span>
                @if (!s.done) { <span class="gs__hint">{{ s.hint }}</span> }
              </a>
            </li>
          }
        </ol>
      </section>
    }
  `,
})
export class GetStarted {
  private store = inject(Store);
  private niches = inject(NichesService);
  private packages = inject(PackageCampaignService);
  private summary = inject(ProfileSummaryService);
  private campaigns = inject(CampaignService);
  private wallet = inject(WalletService);

  private user = this.store.selectSignal(selectCurrentUser);
  role = inject(ActiveProfileService).activeProfile;

  private facts = signal<CreatorFacts>({ xConnected: false, nichesCount: 0, matchCount: null, applied: false, bankAdded: false });
  private brandFacts = signal<BrandFacts>({ campaigns: 0, funded: false, creatorsSelected: false });
  private hidden = signal(false);
  private loaded = signal(false);

  steps = (): Step[] => {
    if (this.role() === 'creative') return creatorSteps(this.facts());
    return this.role() === 'brand' ? brandSteps(this.brandFacts()) : [];
  };
  remaining = () => this.steps().filter((s) => !s.done).length;
  visible = () => this.steps().length > 0 && !this.hidden() && this.loaded() && !allDone(this.steps());

  constructor() {
    // Re-read when the account or the active profile changes.
    effect(() => {
      const u: any = this.user();
      const role = this.role();
      if (!u?.id || !role) return;
      untracked(() => {
        this.hidden.set(this.wasHidden(u.id, role));
        this.loaded.set(false);
        if (role === 'creative') void this.loadCreator(u);
        else if (role === 'brand') void this.loadBrand(u);
      });
    });
  }

  hide(): void {
    const u: any = this.user();
    try { localStorage.setItem(dismissKey(u?.id, this.role() ?? ''), '1'); } catch { /* private mode: it just comes back next visit */ }
    this.hidden.set(true);
  }

  private wasHidden(userId: unknown, role: string): boolean {
    try { return localStorage.getItem(dismissKey(userId, role)) === '1'; } catch { return false; }
  }

  private async loadBrand(u: any): Promise<void> {
    // Each lookup is independent: one failing leaves that step unticked, never hides the card.
    const [summary, mine, wallet] = await Promise.allSettled([
      this.summary.get('brand'),
      firstValueFrom(this.campaigns.getCampaigns(u.id)),
      u.trendors_id ? firstValueFrom(this.wallet.getUserWallet(u.trendors_id)) : Promise.reject(),
    ]);
    const s: any = summary.status === 'fulfilled' ? summary.value : {};
    const balance = Number((wallet.status === 'fulfilled' ? (wallet.value as any)?.data?.balance ?? (wallet.value as any)?.balance : 0) ?? 0);
    this.brandFacts.set({
      campaigns: mine.status === 'fulfilled' ? mine.value.length : 0,
      funded: balance > 0 || Number(s.live ?? 0) > 0 || Number(s.inEscrow ?? 0) > 0 || Number(s.paidOut ?? 0) > 0,
      creatorsSelected: Number(s.creators ?? 0) > 0,
    });
    this.loaded.set(true);
  }

  private async loadCreator(u: any): Promise<void> {
    // Any platform campaigns can run on counts: X, Instagram or Facebook.
    const xConnected = !!u.twitter_handle || (Array.isArray(u.users_media_data) && u.users_media_data.some((m: any) => ['twitter', 'instagram', 'facebook'].includes(m?.social_media_name)));
    const bankAdded = !!(u.payout_account_number || u.paystackRecipientCode);
    this.facts.update((f) => ({ ...f, xConnected, bankAdded }));
    // Each lookup is independent: one failing must not hide the card or block the others.
    const [niches, discover, mine] = await Promise.allSettled([this.niches.load(), this.packages.discover(false), this.packages.mine()]);
    this.facts.update((f) => ({
      ...f,
      nichesCount: niches.status === 'fulfilled' ? niches.value.niches.length : f.nichesCount,
      matchCount: discover.status === 'fulfilled' ? (discover.value?.eligible?.length ?? 0) : f.matchCount,
      applied: mine.status === 'fulfilled' ? (mine.value?.length ?? 0) > 0 : f.applied,
    }));
    this.loaded.set(true);
  }
}
