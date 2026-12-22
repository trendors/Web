import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { PrivateAmountPipe } from '../../core/pipes/private-amount.pipe';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { firstValueFrom } from 'rxjs';
import { MyWork } from '../../core/models/package/package.model';
import { PackageCampaignService } from '../../core/services/package/package-campaign.service';
import { ActiveProfileService } from '../../core/services/activeprofile.service';
import { WalletService } from '../../core/api';
import { selectCurrentUser } from '../../store/auth/sharedState/auth.selector';
import { naira, timeLeft } from '../../pages/layout/package-campaign/package-format';

/**
 * The side panel's money card. A creator sees what they have earned (from the same summary as My work);
 * a brand sees the wallet balance it spends from.
 */
@Component({
  selector: 'app-your-earnings',
  imports: [RouterLink, PrivateAmountPipe],
  templateUrl: './your-earnings.html',
  styleUrls: ['./your-earnings.scss'],
})
export class YourEarnings implements OnInit {
  private readonly api = inject(PackageCampaignService);
  private readonly walletApi = inject(WalletService);
  private readonly store = inject(Store);
  readonly role = inject(ActiveProfileService).activeProfile;
  private readonly user = this.store.selectSignal(selectCurrentUser);
  readonly naira = naira;
  readonly work = signal<MyWork | null>(null);
  readonly balance = signal<number | null>(null);

  readonly isBrand = computed(() => this.role() === 'brand');
  readonly earned = computed(() => (this.work()?.earnings.basePaid ?? 0) + (this.work()?.earnings.bonusPaid ?? 0));
  readonly coming = computed(() => (this.work()?.earnings.baseComing ?? 0) + (this.work()?.earnings.bonusWaiting ?? 0) + (this.work()?.earnings.keptBack ?? 0));
  readonly keptBack = computed(() => this.work()?.earnings.keptBack ?? 0);
  readonly nextCheck = computed(() => {
    const d = this.work()?.earnings.nextBonusCheck;
    return d ? timeLeft(d).replace(' left', '') : '';
  });

  async ngOnInit() {
    if (this.isBrand()) {
      const id = (this.user() as any)?.trendors_id;
      if (!id) return;
      try {
        const res: any = await firstValueFrom(this.walletApi.walletControllerGetUserWallet(String(id)));
        this.balance.set(Number(res?.data?.balance ?? res?.balance ?? 0));
      } catch { this.balance.set(null); }
      return;
    }
    try { this.work.set(await this.api.myWork()); } catch { this.work.set(null); }
  }
}
