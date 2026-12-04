import { environment } from '../../../environments/environment';

export type PaymentProviderName = 'flutterwave' | 'paystack';

const SCRIPTS: Record<PaymentProviderName, { src: string; ready: () => boolean }> = {
  flutterwave: { src: 'https://checkout.flutterwave.com/v3.js', ready: () => typeof (globalThis as any).FlutterwaveCheckout === 'function' },
  paystack: { src: 'https://js.paystack.co/v1/inline.js', ready: () => typeof (globalThis as any).PaystackPop?.setup === 'function' },
};
const loading: Partial<Record<PaymentProviderName, Promise<void>>> = {};

/** Which provider a server answer names; older answers (no provider) were Paystack. */
export function providerOf(p: { provider?: string | null } | null | undefined): PaymentProviderName {
  return p?.provider === 'flutterwave' ? 'flutterwave' : 'paystack';
}

/**
 * Loads the provider's payment script the first time a payment is opened, instead of on every page
 * (it pulls in assets the browser blocks, which logged an error on each page load).
 * Resolves once the script's global exists; a failed load can be retried.
 */
export function loadPaymentScript(provider: PaymentProviderName, doc: Document = document, timeoutMs = 15000): Promise<void> {
  const { src, ready } = SCRIPTS[provider];
  if (ready()) return Promise.resolve();
  if (loading[provider]) return loading[provider]!;
  loading[provider] = new Promise<void>((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = src;
    script.async = true;
    const fail = () => {
      clearTimeout(timer);
      delete loading[provider];
      script.remove();
      reject(new Error('The payment window could not load. Check your connection and try again.'));
    };
    // A blocked or stalled request may never fire load or error; give up after a while so the button recovers.
    const timer = setTimeout(fail, timeoutMs);
    script.onload = () => { clearTimeout(timer); delete loading[provider]; resolve(); };
    script.onerror = fail;
    doc.head.appendChild(script);
  });
  return loading[provider]!;
}

export interface CardPayment {
  /** Which provider the server prepared the payment with. */
  provider?: string | null;
  /** The server's reference: the payment can only be credited under it. */
  reference: string;
  /** Naira, exactly what the server asked for. */
  amount: number;
  email: string;
  /** Shown in the payment window. */
  description?: string;
}

/**
 * Opens the provider's payment window for a payment the server prepared.
 * 'submitted' means the payer finished in the window. That is never proof of payment: callers
 * wait for the server, which re-checks with the provider before crediting anything.
 */
export async function openCardPayment(p: CardPayment): Promise<'submitted' | 'closed'> {
  const provider = providerOf(p);
  if (!SCRIPTS[provider].ready()) await loadPaymentScript(provider).catch(() => undefined);
  if (!SCRIPTS[provider].ready()) throw new Error('The payment window could not load. Check your connection and try again.');
  const key = provider === 'flutterwave' ? environment.flutterwavePublicKey : environment.paystackPublicKey;
  if (!key) throw new Error('Payments are not available right now. Please try again later.');
  if (!p.reference) throw new Error('Could not start payment: missing transaction reference.');

  return new Promise((resolve) => {
    let done = false;
    const finish = (r: 'submitted' | 'closed') => { if (!done) { done = true; resolve(r); } };
    if (provider === 'flutterwave') {
      const modal = (globalThis as any).FlutterwaveCheckout({
        public_key: key,
        tx_ref: p.reference,
        amount: p.amount,
        currency: 'NGN',
        payment_options: 'card, banktransfer, ussd',
        customer: { email: p.email },
        customizations: { title: 'Trendors', description: p.description ?? 'Trendors payment' },
        callback: () => {
          finish('submitted');
          modal?.close?.();
        },
        onclose: () => finish('closed'),
      });
    } else {
      const handler = (globalThis as any).PaystackPop.setup({
        key,
        email: p.email,
        amount: Math.round(p.amount * 100), // Paystack works in kobo
        ref: p.reference,
        currency: 'NGN',
        channels: ['card', 'bank', 'bank_transfer', 'ussd', 'qr'],
        callback: () => finish('submitted'),
        onClose: () => finish('closed'),
      });
      handler.openIframe();
    }
  });
}
