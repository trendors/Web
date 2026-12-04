import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { loadPaymentScript, openCardPayment, providerOf } from './card-payment';

describe('card payments', () => {
  afterEach(() => {
    delete (globalThis as any).FlutterwaveCheckout;
    delete (globalThis as any).PaystackPop;
    document.head.querySelectorAll('script[src*="flutterwave"], script[src*="paystack"]').forEach((s) => s.remove());
    vi.useRealTimers();
  });

  it('reads the provider from the server answer; older answers without one were Paystack', () => {
    expect(providerOf({ provider: 'flutterwave' })).toBe('flutterwave');
    expect(providerOf({ provider: 'paystack' })).toBe('paystack');
    expect(providerOf({})).toBe('paystack');
  });

  describe('loadPaymentScript', () => {
    it('does nothing when the window script is already there', async () => {
      (globalThis as any).FlutterwaveCheckout = () => undefined;
      await loadPaymentScript('flutterwave');
      expect(document.head.querySelector('script[src*="flutterwave"]')).toBeNull();
    });

    it('adds the script once, however many times it is asked for', async () => {
      const a = loadPaymentScript('flutterwave');
      const b = loadPaymentScript('flutterwave');
      const scripts = document.head.querySelectorAll('script[src*="flutterwave"]');
      expect(scripts.length).toBe(1);
      expect((scripts[0] as HTMLScriptElement).src).toBe('https://checkout.flutterwave.com/v3.js');
      (globalThis as any).FlutterwaveCheckout = () => undefined;
      (scripts[0] as HTMLScriptElement).onload!(new Event('load'));
      await expect(Promise.all([a, b])).resolves.toBeDefined();
    });

    it('gives up after a while if the script never answers, so it can be retried', async () => {
      vi.useFakeTimers();
      const p = loadPaymentScript('paystack', document, 1000);
      const settled = expect(p).rejects.toThrow('could not load');
      await vi.advanceTimersByTimeAsync(1001);
      await settled;
      expect(document.head.querySelector('script[src*="paystack"]')).toBeNull();
    });
  });

  describe('openCardPayment', () => {
    beforeEach(() => { environment.flutterwavePublicKey = 'FLWPUBK_TEST-spec'; });

    it('refuses to open without a public key', async () => {
      (globalThis as any).FlutterwaveCheckout = vi.fn();
      environment.flutterwavePublicKey = '';
      await expect(openCardPayment({ provider: 'flutterwave', reference: 'r', amount: 100, email: 'a@b.co' })).rejects.toThrow('not available');
      expect((globalThis as any).FlutterwaveCheckout).not.toHaveBeenCalled();
    });

    it('refuses to open without the server reference', async () => {
      (globalThis as any).FlutterwaveCheckout = vi.fn();
      await expect(openCardPayment({ provider: 'flutterwave', reference: '', amount: 100, email: 'a@b.co' })).rejects.toThrow('missing transaction reference');
    });

    it('reports a close without paying as closed', async () => {
      const flw = vi.fn((opts: any) => { opts.onclose(true); return { close: vi.fn() }; });
      (globalThis as any).FlutterwaveCheckout = flw;
      await expect(openCardPayment({ provider: 'flutterwave', reference: 'r', amount: 2500.5, email: 'a@b.co' })).resolves.toBe('closed');
      expect(flw.mock.calls[0][0]).toMatchObject({ amount: 2500.5, tx_ref: 'r', payment_options: 'card, banktransfer, ussd' });
    });
  });
});
