import { provideTestDefaults } from '../../../core/testing/test-providers';
import { provideAppMockStore } from '../../../core/testing/mock-store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MockStore } from '@ngrx/store/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { signal } from '@angular/core';
import { ActiveProfileService, ProfileType } from '../../../core/services/activeprofile.service';

import { Profile } from './profile';
import { WalletService } from '../../../core/services/wallet/wallet.service';
import { ToastService } from '../../../components/toast/toast.service';
import { selectCurrentUser } from '../../../store/auth/sharedState/auth.selector';

const user = (over: Record<string, unknown> = {}) => ({ id: 25, trendors_id: 'TR-25', email: 'ada@mail.com', user_name: 'ada', ...over });
const saved = { success: true, bankName: 'United Bank For Africa', accountNumber: '0123456952', accountName: 'Sunday Sayil', bankCode: '033' };

describe('Profile: the wallet tab', () => {
  let fixture: ComponentFixture<Profile>;
  let component: Profile;
  let store: MockStore;
  let wallet: { getAccountDetails: ReturnType<typeof vi.fn>; addBankAccount: ReturnType<typeof vi.fn>; checkBankAccount: ReturnType<typeof vi.fn>; fetchBanks: ReturnType<typeof vi.fn>; withdraw: ReturnType<typeof vi.fn> };

  async function open(u: ReturnType<typeof user>, details: unknown = saved, profile: ProfileType = 'creative') {
    wallet.getAccountDetails.mockImplementation(() => (details instanceof Error ? throwError(() => details) : of(details)));
    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
        ...provideTestDefaults().filter((p) => p !== undefined),
        { provide: WalletService, useValue: wallet },
        { provide: ActiveProfileService, useValue: { activeProfile: signal(profile), hasBothProfiles: signal(false), hasOnlyBrandProfile: signal(profile === 'brand'), init: () => undefined } },
      ],
    }).compileComponents();
    store = TestBed.inject(MockStore);
    store.overrideSelector(selectCurrentUser, u as any);
    store.refreshState();
    fixture = TestBed.createComponent(Profile);
    component = fixture.componentInstance;
    component.activeTab = 'wallet';
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const text = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const button = (label: RegExp) => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => label.test(b.textContent ?? '')) as HTMLButtonElement | undefined;

  beforeEach(() => {
    wallet = { getAccountDetails: vi.fn(), addBankAccount: vi.fn(), checkBankAccount: vi.fn(() => of({ matches: true, accountName: "TEST USER" })), fetchBanks: vi.fn(() => of([])), withdraw: vi.fn() };
  });

  it('should create', async () => {
    await open(user());
    expect(component).toBeTruthy();
  });

  describe('with a bank account saved', () => {
    it('shows the bank, a masked account number and the account name', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }));
      expect(wallet.getAccountDetails).toHaveBeenCalledWith('RCP_1');
      expect(text()).toContain('Payouts are sent to this bank account.');
      expect(text()).toContain('United Bank For Africa');
      expect(text()).toContain('••••••6952');
      expect(text()).toContain('Sunday Sayil');
      expect(text()).not.toContain('0123456952'); // the full number is never shown
    });

    it('shows the details, not the form, until the user chooses to change them', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }));
      expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
      expect(button(/Change account/)).toBeDefined();
      expect(button(/Save withdrawal account/)).toBeUndefined();
    });

    it('opens the form, filled in, when they change it, and goes back on Cancel', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }));
      button(/Change account/)!.click();
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('form')).not.toBeNull();
      expect(component.bankForm.value.accountNumber).toBe('0123456952');
      expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#bank')!.value).toBe('United Bank For Africa');
      component.bankForm.patchValue({ accountNumber: '9999999999' }); // an unsaved edit
      button(/Cancel/)!.click();
      fixture.detectChanges();
      expect(text()).toContain('••••••6952');
      expect(component.bankForm.value.accountNumber).toBe('0123456952'); // the edit was dropped
    });

    it('fills the name from the bank and saves only the number and bank', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }));
      wallet.checkBankAccount.mockReturnValue(of({ accountName: 'OBI ADA', matches: true, ownerName: 'Ada Obi' }));
      wallet.addBankAccount.mockReturnValue(of({ success: true }));
      button(/Change account/)!.click();
      component.bankSearchCtrl.setValue('GTBank', { emitEvent: false });
      component.bankForm.patchValue({ accountNumber: '1112223333' });
      fixture.detectChanges();
      expect(wallet.checkBankAccount).toHaveBeenCalledWith('1112223333', '033');
      expect(component.bankForm.controls.accountName.value).toBe('OBI ADA');
      expect(text()).toContain('Confirmed by your bank');
      component.onSaveBankAccount();
      fixture.detectChanges();
      const sent = wallet.addBankAccount.mock.calls[0][0];
      expect(sent).toEqual(expect.objectContaining({ accountNumber: '1112223333', bankCode: '033' }));
      expect(sent.accountName).toBeUndefined();
      expect(text()).toContain('GTBank');
      expect(text()).toContain('••••••3333');
      expect(text()).toContain('OBI ADA');
      expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
    });

    it('refuses an account in someone else\'s name, with the bank\'s reason', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }));
      wallet.checkBankAccount.mockReturnValue(of({ accountName: 'BELLO MUSA', matches: false, ownerName: 'Ada Obi', message: 'This account belongs to BELLO MUSA, which does not match your name on Trendors (Ada Obi).' }));
      button(/Change account/)!.click();
      component.bankForm.patchValue({ accountNumber: '4445556666' });
      fixture.detectChanges();
      expect(text()).toContain('belongs to BELLO MUSA');
      const save = button(/Save withdrawal account/)!;
      expect(save.disabled).toBe(true);
      component.onSaveBankAccount();
      expect(wallet.addBankAccount).not.toHaveBeenCalled();
    });

    it('does not ask the bank about the saved account when the page opens', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }));
      button(/Change account/)!.click();
      fixture.detectChanges();
      expect(wallet.checkBankAccount).not.toHaveBeenCalled();
    });

    it('stays on the form with the old details when saving fails', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }));
      wallet.checkBankAccount.mockReturnValue(of({ accountName: 'OBI ADA', matches: true, ownerName: 'Ada Obi' }));
      wallet.addBankAccount.mockReturnValue(of({ success: false }));
      button(/Change account/)!.click();
      component.bankForm.patchValue({ accountNumber: '1112223333' });
      component.onSaveBankAccount();
      fixture.detectChanges();
      expect(wallet.addBankAccount).toHaveBeenCalled();
      expect(component.editingBank()).toBe(true);
      expect(component.savedBank()?.accountName).toBe('Sunday Sayil');
    });
  });

  describe('with no bank account saved', () => {
    it('shows the form, asking for the account, and asks the server nothing', async () => {
      await open(user());
      expect(wallet.getAccountDetails).not.toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).querySelector('form')).not.toBeNull();
      expect(text()).toContain('Add the bank account your payouts are sent to.');
      expect(text()).not.toContain('Change account');
      expect(button(/Cancel/)).toBeUndefined();
    });
  });

  it('falls back to the form when the saved account cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open(user({ paystackRecipientCode: 'RCP_1' }), new Error('offline'));
    expect(component.savedBank()).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).not.toBeNull();
  });

  it('finds the account when the full profile arrives after the first update', async () => {
    await open(user()); // the first update has no recipient code
    expect(wallet.getAccountDetails).not.toHaveBeenCalled();
    store.overrideSelector(selectCurrentUser, user({ paystackRecipientCode: 'RCP_9' }) as any);
    store.refreshState();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(wallet.getAccountDetails).toHaveBeenCalledWith('RCP_9');
    expect(text()).toContain('••••••6952');
  });

  it('does not fetch the same account again on later updates', async () => {
    await open(user({ paystackRecipientCode: 'RCP_1' }));
    store.overrideSelector(selectCurrentUser, user({ paystackRecipientCode: 'RCP_1', first_name: 'Ada' }) as any);
    store.refreshState();
    expect(wallet.getAccountDetails).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['0123456952', '••••••6952'],
    ['1234', '1234'],
    ['', ''],
    [null, ''],
  ])('masks %j as %j', async (input, expected) => {
    await open(user());
    expect(component.maskAccount(input as any)).toBe(expected);
  });

  describe('withdrawing', () => {
    async function openWithBalance(balance: number, u = user({ paystackRecipientCode: 'RCP_1' }), withdrawable = balance) {
      await open(u);
      component.balance.set(balance);
      component.withdrawable.set(withdrawable);
      fixture.detectChanges();
    }
    const withdrawBtn = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.balance-actions button')).find((b) => /Withdraw/.test(b.textContent ?? '')) as HTMLButtonElement;
    const submit = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.withdraw-form button[type=submit]')!;

    it('cannot withdraw without a saved bank account, and says why', async () => {
      await openWithBalance(5000, user());
      expect(withdrawBtn().disabled).toBe(true);
      expect(text()).toContain('Add a withdrawal account below to withdraw your earnings.');
    });

    it('cannot withdraw an empty balance', async () => {
      await openWithBalance(0);
      expect(withdrawBtn().disabled).toBe(true);
    });

    it('shows where the money goes, and sends the amount to the server', async () => {
      wallet.withdraw.mockReturnValue(of({ error: false, message: 'ok' }));
      await openWithBalance(5000);
      withdrawBtn().click();
      fixture.detectChanges();
      expect(text()).toContain('Sent to United Bank For Africa ••••••6952 (Sunday Sayil).');
      component.withdrawCtrl.setValue(3000);
      submit().click();
      fixture.detectChanges();
      expect(wallet.withdraw).toHaveBeenCalledWith('TR-25', 3000);
      expect((fixture.nativeElement as HTMLElement).querySelector('.withdraw-form')).toBeNull();
    });

    it('fills in the whole-naira part of the balance with All (kobo stays in the wallet)', async () => {
      await openWithBalance(7250.5);
      withdrawBtn().click();
      fixture.detectChanges();
      button(/^All$/)!.click();
      expect(component.withdrawCtrl.value).toBe(7250);
    });

    it('refuses an amount with kobo without asking the server', async () => {
      await openWithBalance(5000);
      withdrawBtn().click();
      fixture.detectChanges();
      component.withdrawCtrl.setValue(1999.5);
      submit().click();
      fixture.detectChanges();
      expect(wallet.withdraw).not.toHaveBeenCalled();
      expect(text()).toContain('Enter a whole naira amount, without kobo.');
    });

    it('cannot withdraw when less than ₦1 was earned', async () => {
      await openWithBalance(0.5);
      expect(withdrawBtn().disabled).toBe(true);
    });

    it('refuses more than the balance without asking the server', async () => {
      await openWithBalance(4000);
      withdrawBtn().click();
      fixture.detectChanges();
      component.withdrawCtrl.setValue(4500);
      submit().click();
      fixture.detectChanges();
      expect(wallet.withdraw).not.toHaveBeenCalled();
      expect(text()).toContain('You can withdraw up to ₦4,000: only money earned from campaigns can be withdrawn, in whole naira.');
    });

    it('offers only the earned part of the balance, and says why', async () => {
      await openWithBalance(10000, undefined, 3000);
      expect(text()).toContain('₦3,000 can be withdrawn. Only money earned from campaigns can be withdrawn.');
      withdrawBtn().click();
      fixture.detectChanges();
      button(/^All$/)!.click();
      expect(component.withdrawCtrl.value).toBe(3000);
      component.withdrawCtrl.setValue(5000);
      submit().click();
      fixture.detectChanges();
      expect(wallet.withdraw).not.toHaveBeenCalled();
    });

    it('refuses less than the smallest withdrawal (₦3,000) without asking the server', async () => {
      await openWithBalance(5000);
      withdrawBtn().click();
      fixture.detectChanges();
      component.withdrawCtrl.setValue(2999);
      submit().click();
      fixture.detectChanges();
      expect(wallet.withdraw).not.toHaveBeenCalled();
      expect(text()).toContain('The smallest withdrawal is ₦3,000.');
    });

    it('cannot withdraw below the minimum, and says when it can', async () => {
      await openWithBalance(2500);
      expect(withdrawBtn().disabled).toBe(true);
      expect(text()).toContain('You can withdraw once you have ₦3,000 or more to withdraw.');
    });

    it('tells the creator a queued withdrawal is confirmed and coming', async () => {
      wallet.withdraw.mockReturnValue(of({ error: false, status: 'queued', message: 'queued' }));
      await openWithBalance(10000);
      const toast = { show: vi.spyOn(TestBed.inject(ToastService), 'show') };
      withdrawBtn().click();
      fixture.detectChanges();
      component.withdrawCtrl.setValue(5000);
      submit().click();
      fixture.detectChanges();
      expect(toast.show).toHaveBeenCalledWith('Your ₦5,000 withdrawal is confirmed. It will reach your bank within 1 to 2 working days.', 'success', 8000);
    });

    it('tells the creator when a large withdrawal is being reviewed', async () => {
      wallet.withdraw.mockReturnValue(of({ error: false, status: 'awaiting_approval', message: 'held' }));
      await openWithBalance(300000);
      withdrawBtn().click();
      fixture.detectChanges();
      component.withdrawCtrl.setValue(250000);
      submit().click();
      fixture.detectChanges();
      expect(wallet.withdraw).toHaveBeenCalledWith('TR-25', 250000);
      expect((fixture.nativeElement as HTMLElement).querySelector('.withdraw-form')).toBeNull();
    });

    it('cannot withdraw when nothing was earned', async () => {
      await openWithBalance(10000, undefined, 0);
      expect(withdrawBtn().disabled).toBe(true);
    });

    it("shows the server's reason when the withdrawal fails, and keeps the form open", async () => {
      wallet.withdraw.mockReturnValue(throwError(() => ({ error: { message: 'Withdrawals are locked until tomorrow.' } })));
      await openWithBalance(5000);
      withdrawBtn().click();
      fixture.detectChanges();
      component.withdrawCtrl.setValue(3000);
      submit().click();
      fixture.detectChanges();
      expect(text()).toContain('Withdrawals are locked until tomorrow.');
      expect((fixture.nativeElement as HTMLElement).querySelector('.withdraw-form')).not.toBeNull();
    });
  });

  describe('as a brand', () => {
    it('can top up but not withdraw, has no withdrawal account, and is told how refunds work', async () => {
      await open(user({ paystackRecipientCode: 'RCP_1' }), saved, 'brand');
      component.balance.set(10000);
      fixture.detectChanges();
      expect(button(/Top up/)).toBeDefined();
      expect(button(/Withdraw/)).toBeUndefined();
      expect(text()).not.toContain('Withdrawal account');
      expect(text()).toContain('Your balance can be spent on campaigns.');
      expect(text()).toContain('For a refund to your card or bank, message Trendors');
    });
  });
});
