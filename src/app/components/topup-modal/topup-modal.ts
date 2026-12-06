
import {
  Component,
  Output,
  EventEmitter,
  inject,
  signal,
  Input,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  trigger,
  style,
  animate,
  transition
} from '@angular/animations';

import { Store } from '@ngrx/store';
import { take, timeout } from 'rxjs';

import { selectCurrentUser } from '../../store/auth/sharedState/auth.selector';
import { User } from '../../core/models/users/user.model';
import { environment } from '../../../environments/environment';
import { UtilityService } from '../../core/api';
import { ToastService } from '../toast/toast.service';

import { openCardPayment } from '../../core/utils/card-payment';
import { PlatformSettingsService } from '../../core/services/settings/platform-settings.service';

@Component({
  selector: 'app-topup-modal',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    FormsModule
  ],
  animations: [
    trigger('backdrop', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('200ms ease', style({ opacity: 1 }))
      ]),
      transition(':leave', [
        animate('180ms ease', style({ opacity: 0 }))
      ])
    ]),
  ],
  templateUrl: './topup-modal.html',
  styleUrl: './topup-modal.scss',
})
export class TopupModalComponent implements OnInit {

  @Input() userEmail = '';
  @Input() amount?: number;
  @Input() fixedAmount = false;
  @Output() closed = new EventEmitter<void>();
  @Output() topupSuccess = new EventEmitter<any>();

  private store = inject(Store);
  private utilityApi = inject(UtilityService);
  private toast = inject(ToastService);
  private platformSettings = inject(PlatformSettingsService);

  /** The smallest top-up (admin setting; the server enforces it too). */
  get minTopup(): number { return this.platformSettings.minTopup(); }
  /** A campaign shortfall below the minimum is topped up to the minimum; the extra stays in the wallet. */
  get raisedToMinimum(): boolean { return this.fixedAmount && this.amount !== undefined && this.amount !== null && this.amount < this.minTopup; }

  user?: User

  // Static presets: always rendered, never gated behind entered amounts.
  readonly presets = [
    1_000,
    2_000,
    5_000,
    10_000,
    20_000,
    50_000
  ];

  selectedPreset = signal<number | null>(null);
  customAmount = '';
  isProcessing = signal(false);
  errorMsg = signal('');
  successMsg = signal('');


  awaitingConfirmation = signal(false);
  private pendingReference: string | null = null;
  private paidAmount = 0;

  private cdr = inject(ChangeDetectorRef);

  ngOnInit(): void {
    this.initializeAmount();

    this.store
      .select(selectCurrentUser)
      .pipe(take(1))
      .subscribe((user) => {
        if (user) {
          this.user = user as User;
          this.userEmail = user.email as string;
          this.cdr.markForCheck(); // or detectChanges()
        }
      });
  }

  private initializeAmount(): void {

    if (this.amount === undefined || this.amount === null) {
      return;
    }

    if (this.amount < this.minTopup && !this.fixedAmount) {
      this.errorMsg.set(`Minimum top-up is ₦${this.minTopup.toLocaleString('en-NG')}.`);
      return;
    }

    if (this.presets.includes(this.amount)) {

      this.selectedPreset.set(this.amount);
      this.customAmount = '';

    } else {

      this.selectedPreset.set(null);
      this.customAmount = this.amount.toString();

    }
  }


  // ─────────────────────────────────────────────────────────────
  // Final Amount
  // ─────────────────────────────────────────────────────────────

  get finalAmount(): number {

    if (this.fixedAmount && this.amount !== undefined) {
      return Math.max(this.amount, this.minTopup);
    }

    return this.selectedPreset() ??
      (parseInt(this.customAmount, 10) || 0);
  }

  get isValid(): boolean {
    return this.finalAmount >= this.minTopup;
  }

  selectPreset(amount: number): void {

    if (this.fixedAmount) {
      return;
    }

    this.selectedPreset.set(amount);

    this.customAmount = '';

    this.resetStatus();
  }

  onCustomInput(): void {

    if (this.fixedAmount) {
      return;
    }

    this.selectedPreset.set(null);

    this.resetStatus();
  }

  /** Clear any previous outcome when the user starts over. */
  private resetStatus(): void {
    this.errorMsg.set('');
    this.successMsg.set('');
    this.awaitingConfirmation.set(false);
    this.pendingReference = null;
  }

  initiatePayment(): void {

    if (!this.isValid) {

      this.errorMsg.set(
        `Minimum top-up is ₦${this.minTopup.toLocaleString('en-NG')}.`
      );

      return;
    }

    if (!environment.flutterwavePublicKey && !environment.paystackPublicKey) {
      this.errorMsg.set('Payments are not available right now. Please try again later.');
      console.error('No payment public key is configured for this environment.');
      return;
    }

    this.isProcessing.set(true);

    this.errorMsg.set('');
    this.successMsg.set('');

    // Freeze the amount: the popup must charge exactly what was initialized.
    const amount = this.finalAmount;

    // The server records the top-up and says which payment window to open. (The amount is sent in kobo.)
    this.utilityApi
      .utilityControllerInitialize({
        email: this.userEmail,
        trendors_id: String(this.user?.trendors_id ?? ''),
        amount: amount * 100,
      })
      .pipe(
        // A hanging backend must never leave the button on "Processing…" forever.
        timeout(30000),
      )
      .subscribe({

        next: (res) => {
          void this.launchPayment(res?.data ?? res, amount);
        },

        error: (err) => {

          this.isProcessing.set(false);

          this.errorMsg.set(
            err?.name === 'TimeoutError'
              ? 'Payment initialization timed out. Please try again.'
              : (err?.error?.message ??
                'Could not initialize payment. Try again.')
          );

          console.error(
            'Initialize error:',
            err
          );
        }

      });
  }

  /** Opens the payment window for the top-up the server prepared (Flutterwave, or Paystack as a fallback). */
  private async launchPayment(
    paymentData: { reference: string; provider?: string | null },
    amount: number,
  ): Promise<void> {
    try {
      const result = await openCardPayment({
        provider: paymentData?.provider,
        reference: paymentData?.reference,
        amount,
        email: this.userEmail,
        description: 'Wallet top-up',
      });
      this.isProcessing.set(false);
      if (result === 'submitted') {
        this.paidAmount = amount;
        this.pendingReference = paymentData.reference;
        this.awaitingConfirmation.set(true);
      }
    } catch (err: any) {
      // A failed script load or a bad reference would otherwise leave the button stuck on "Processing…" forever.
      this.isProcessing.set(false);
      this.errorMsg.set(err?.message || 'Could not start payment. Try again.');
      console.error('Launch payment error:', err);
    }
  }

  close(): void {

    if (!this.isProcessing()) {
      this.closed.emit();
    }
  }

  confirmCompletion(): void {

    if (!this.pendingReference) {
      this.errorMsg.set('Missing payment reference. Please contact support.');
      return;
    }

    // The wallet is credited by the backend once the payment provider confirms
    // the charge; the window's callback alone is not proof of payment, so the
    // copy says "submitted", not "credited".
    this.awaitingConfirmation.set(false);
    this.successMsg.set('Payment submitted. Your wallet will be credited as soon as the payment is confirmed.');
    this.toast.show('Payment submitted.', 'success');
    this.topupSuccess.emit({ reference: this.pendingReference, amount: this.paidAmount });
    this.pendingReference = null;
    // Briefly show the Completed status, then disappear via the parent.
    setTimeout(() => this.closed.emit(), 1500);

  }



}