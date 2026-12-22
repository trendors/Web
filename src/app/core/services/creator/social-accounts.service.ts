import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** One connected account: its follower count, when it was read, and when the creator may refresh it. */
export interface SocialAccount {
  platform: string;
  handle: string | null;
  /** The name and picture on the account itself, when the platform shares them. */
  displayName?: string | null;
  image?: string | null;
  followers: number | null;
  updatedAt: string | null;
  /** "today", "2 days ago". */
  updatedAgo: string | null;
  /** Set while "Refresh" is not available yet (once a day per account). */
  canRefreshAt: string | null;
  needsReconnect: boolean;
  /** 'bio': added with a bio code and checked by Trendors; 'login': signed in through the platform. */
  via?: 'bio' | 'login';
}

/** Adding an account without signing in: a code in the bio, checked by Trendors. */
export interface AccountClaim {
  id: number;
  kind: 'add' | 'update';
  platform: 'twitter' | 'instagram' | 'facebook' | 'tiktok';
  handle: string;
  code: string;
  status: 'pending' | 'submitted' | 'approved' | 'rejected' | 'expired' | 'cancelled';
  /** Where the code goes, e.g. "your Instagram bio (Edit profile → Bio)". */
  where: string;
  profileUrl: string;
  followers: number | null;
  reason: string | null;
  expiresAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
}

/** The signed-in creator's connected accounts' follower counts, refreshed from the platforms. */
@Injectable({ providedIn: 'root' })
export class SocialAccountsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/social-accounts/me`;

  async mine(): Promise<SocialAccount[]> {
    const r = await firstValueFrom(this.http.get<{ data: SocialAccount[] }>(this.url));
    return r?.data ?? [];
  }

  async claims(): Promise<AccountClaim[]> {
    const r = await firstValueFrom(this.http.get<{ data: AccountClaim[] }>(`${this.url}/claims`));
    return r?.data ?? [];
  }

  async startClaim(platform: string, handle: string): Promise<AccountClaim> {
    const r = await firstValueFrom(this.http.post<{ data: AccountClaim }>(`${this.url}/claims`, { platform, handle }));
    return r.data;
  }

  /** "I've added it": on X the bio is checked at once (`approved`), otherwise Trendors looks. */
  async submitClaim(id: number): Promise<{ claim: AccountClaim; approved: boolean }> {
    const r = await firstValueFrom(this.http.post<{ data: { claim: AccountClaim; approved: boolean } }>(`${this.url}/claims/${id}/submit`, {}));
    return r.data;
  }

  async cancelClaim(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.url}/claims/${id}`));
  }

  /** Whether this server can sign creators in with TikTok (it needs TikTok's app keys). */
  async tiktokReady(): Promise<boolean> {
    try {
      const r = await firstValueFrom(this.http.get<{ configured: boolean }>(`${environment.apiUrl}/user/tiktok/status`));
      return !!r?.configured;
    } catch {
      return false;
    }
  }

  /** The TikTok sign-in page for the signed-in creator, to open in a popup. */
  async tiktokConnectUrl(): Promise<string> {
    const r = await firstValueFrom(this.http.get<{ url: string }>(`${environment.apiUrl}/user/tiktok/connect-url`));
    return r.url;
  }

  /** Disconnect a TikTok account connected by signing in (Trendors' access is revoked at TikTok too). */
  async disconnectTiktok(): Promise<void> {
    await firstValueFrom(this.http.delete(`${environment.apiUrl}/user/tiktok/connection`));
  }

  /** Remove an account that was added with a bio code (TikTok has no sign-in to disconnect). */
  async removeBioAccount(platform: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.url}/${encodeURIComponent(platform)}/bio-account`));
  }

  /** For an Instagram, Facebook or TikTok account added with a bio code: ask Trendors to re-check its followers (once a week). */
  async requestUpdate(platform: string): Promise<AccountClaim> {
    const r = await firstValueFrom(this.http.post<{ data: AccountClaim }>(`${this.url}/${encodeURIComponent(platform)}/update-request`, {}));
    return r.data;
  }

  /** Read the follower count again now. The server allows it once a day per account. */
  async refresh(platform: string): Promise<SocialAccount> {
    const r = await firstValueFrom(this.http.post<{ data: { account: SocialAccount } }>(`${this.url}/${encodeURIComponent(platform)}/refresh`, {}));
    return r.data.account;
  }
}
