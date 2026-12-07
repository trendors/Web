import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '../../../../environments/environment';

export interface PlatformSettings {
  platform_fee_pct: number;
  open_rate_per_click: number;
  open_min_budget: number;
  share_min_pay: number;
  share_campaign_fee_pct: number;
  share_hold_hours: number;
  tier_prices: Record<string, number>;
  invite_expiry_days: number;
  min_topup: number;
  min_withdrawal: number;
  max_withdrawal: number;
  daily_withdrawal_limit: number;
  new_account_days: number;
  new_account_daily_withdrawal_limit: number;
  legacy_campaigns_enabled: boolean;
  auto_assign_creators: boolean;
  brand_swaps_per_place: number;
  auto_offer_hours: number;
  max_active_campaigns_per_creator: number;
}

/** Shown until the server answers (and if it never does), so screens never wait on this. */
export const DEFAULT_SETTINGS: PlatformSettings = {
  platform_fee_pct: 0,
  open_rate_per_click: 70,
  open_min_budget: 25000,
  share_min_pay: 50,
  share_campaign_fee_pct: 20,
  share_hold_hours: 24,
  tier_prices: { Nano: 8000, Micro: 18000, Mid: 40000, Macro: 90000 },
  invite_expiry_days: 7,
  min_topup: 1000,
  min_withdrawal: 3000,
  max_withdrawal: 500_000,
  daily_withdrawal_limit: 1_000_000,
  new_account_days: 30,
  new_account_daily_withdrawal_limit: 100_000,
  // Share & earn and older campaigns are off unless an admin turns them on.
  legacy_campaigns_enabled: false,
  // Trendors assigns creators to package campaigns; brands don't search or pick.
  auto_assign_creators: true,
  brand_swaps_per_place: 1,
  auto_offer_hours: 24,
  max_active_campaigns_per_creator: 2,
};

/**
 * Prices, rates and limits that admins control. The server is the source of
 * truth: it enforces these on its own, so what is shown here is for display
 * and for pre-checking the form.
 */
@Injectable({ providedIn: 'root' })
export class PlatformSettingsService {
  private http = inject(HttpClient, { optional: true });
  private readonly _values = signal<PlatformSettings>(DEFAULT_SETTINGS);

  readonly values = this._values.asReadonly();
  readonly openRate = computed(() => this._values().open_rate_per_click);
  readonly openMinBudget = computed(() => this._values().open_min_budget);
  readonly shareMinPay = computed(() => this._values().share_min_pay);
  readonly shareFeePct = computed(() => this._values().share_campaign_fee_pct);
  readonly shareHoldHours = computed(() => this._values().share_hold_hours);
  readonly tierPrices = computed(() => this._values().tier_prices);
  readonly inviteExpiryDays = computed(() => this._values().invite_expiry_days);
  readonly platformFeePct = computed(() => this._values().platform_fee_pct);
  /** Share & earn and the older campaign flow (admin setting). Off by default: only package campaigns are offered. */
  /** Trendors picks creators for package campaigns (admin setting, on by default). */
  readonly autoAssign = computed(() => this._values().auto_assign_creators !== false);
  readonly swapsPerPlace = computed(() => Number(this._values().brand_swaps_per_place) || 0);
  readonly offerHours = computed(() => Number(this._values().auto_offer_hours) || 24);
  readonly legacyOn = computed(() => this._values().legacy_campaigns_enabled === true);
  readonly minTopup = computed(() => Number(this._values().min_topup) || 0);
  readonly minWithdrawal = computed(() => Number(this._values().min_withdrawal) || 0);
  readonly maxWithdrawal = computed(() => Number(this._values().max_withdrawal) || 0);

  constructor() {
    this.refresh();
  }

  refresh(): void {
    this.http?.get<{ data?: Partial<PlatformSettings> }>(`${environment.apiUrl}/settings/public`).subscribe({
      next: (res) => this._values.set({ ...DEFAULT_SETTINGS, ...(res?.data ?? {}) }),
      error: () => {
        /* keep the defaults */
      },
    });
  }
}
