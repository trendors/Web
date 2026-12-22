import { Pipe, PipeTransform, inject } from '@angular/core';
import { AmountPrivacyService } from '../services/privacy/amount-privacy.service';

/** Always the same length, so it does not give away how big the amount is. */
export const HIDDEN_AMOUNT = '₦••••';
/** A plain count (for example, active campaigns) hidden along with the money. */
export const HIDDEN_COUNT = '••••';

/**
 * `{{ naira(x) | privateAmount }}`: the person's own money, hidden while they have amounts hidden. Not for prices,
 * offers or a payment being confirmed, which they need to see. Impure so it follows the setting.
 */
@Pipe({ name: 'privateAmount', pure: false })
export class PrivateAmountPipe implements PipeTransform {
  private readonly privacy = inject(AmountPrivacyService);

  transform(text: string): string {
    // Placeholders ("—", "…") hold no amount and stay as they are.
    if (!this.privacy.hidden() || !/\d/.test(text)) return text;
    return /^\d+$/.test(text) ? HIDDEN_COUNT : HIDDEN_AMOUNT;
  }
}
