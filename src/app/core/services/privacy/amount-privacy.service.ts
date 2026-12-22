import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export const HIDE_AMOUNTS_KEY = 'hideAmounts';

/**
 * Whether the person's own money (balances, earnings, transactions, spending) is hidden on screen, so nobody
 * looking over their shoulder can read it. Remembered on this device, also after signing out.
 */
@Injectable({ providedIn: 'root' })
export class AmountPrivacyService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly _hidden = signal(this.read());
  readonly hidden = this._hidden.asReadonly();

  toggle(): void {
    this._hidden.update((h) => !h);
    try {
      if (this._hidden()) localStorage.setItem(HIDE_AMOUNTS_KEY, '1');
      else localStorage.removeItem(HIDE_AMOUNTS_KEY);
    } catch {
      // storage blocked (private mode): the choice still applies for this visit
    }
  }

  private read(): boolean {
    if (!this.isBrowser) return false;
    try {
      return localStorage.getItem(HIDE_AMOUNTS_KEY) === '1';
    } catch {
      return false;
    }
  }
}
