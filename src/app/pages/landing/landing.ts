import { ChangeDetectionStrategy, Component, PLATFORM_ID, afterNextRender, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../../environments/environment';
import { PackageInfo } from '../../core/models/package/package.model';
import { PlatformSettingsService } from '../../core/services/settings/platform-settings.service';
import { isTokenExpired } from '../../core/utils/jwt';
import { priceCards } from './pricing';

/**
 * trendors.app's front page: what Trendors is, how it works, what it costs, and the way in (sign up or log in).
 * Signed-in visitors and the mobile app go straight to the app.
 */
@Component({
  selector: 'app-landing',
  imports: [RouterLink],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Landing {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly settings = inject(PlatformSettingsService);

  readonly year = new Date().getFullYear();
  readonly menuOpen = signal(false);
  readonly packages = signal<PackageInfo[] | null>(null);
  readonly packagesFailed = signal(false);
  readonly feePct = this.settings.platformFeePct;
  readonly cards = computed(() => priceCards(this.packages() ?? [], this.feePct()));

  readonly faqs = [
    {
      q: 'How do I pay?',
      a: 'In naira, by card, bank transfer or USSD, through Flutterwave. You see the full price, including our service fee, before you pay.',
    },
    {
      q: 'What if a creator doesn’t deliver?',
      a: 'Creators are only paid for work you approve that is checked as posted. Money for work that isn’t done goes back to your Trendors wallet when the campaign closes.',
    },
    {
      q: 'Is there a subscription?',
      a: 'No. You pay per campaign: the creator money plus a service fee. Creators keep 100% of their fee.',
    },
    {
      q: 'How are posts checked?',
      a: 'Through the platform where possible, or by our team from the creator’s proof. Bonuses are paid only when a post reaches its target within the agreed time.',
    },
    {
      q: 'How do creators get paid?',
      a: 'Earnings land in the creator’s Trendors wallet once the work is approved and checked, and can be withdrawn to any Nigerian bank account in their own name (from ₦3,000).',
    },
  ];

  constructor() {
    inject(Title).setTitle('Trendors · Influencer campaigns that pay for results');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Run influencer campaigns with verified Nigerian creators. Pick a package, approve the work, and pay only for posts that go live. Unused money comes back to you.',
    });

    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      // The app on a phone, or someone already signed in, wants the app rather than the front page.
      let token: string | null = null;
      try { token = localStorage.getItem('token'); } catch { token = null; }
      if (!isTokenExpired(token)) {
        void this.router.navigate(['/home']);
        return;
      }
      if (Capacitor.isNativePlatform()) {
        void this.router.navigate(['/login']);
        return;
      }
    }

    // The page is prerendered, so prices are fetched in the browser: always the current ones.
    afterNextRender(() => {
      this.http.get<{ data?: PackageInfo[] }>(`${environment.apiUrl}/campaign-plan/packages`).subscribe({
        next: (res) => this.packages.set(res?.data ?? []),
        error: () => { this.packages.set([]); this.packagesFailed.set(true); },
      });
    });
  }

  toggleMenu() { this.menuOpen.update((v) => !v); }
  closeMenu() { this.menuOpen.set(false); }
}
