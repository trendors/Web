import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { CampaignService } from '../../api';
import { FakeSocket } from '../../testing/fake-socket';
import { RealtimeEvent, SocketService } from '../../../socket.service';
import { CampaignCheckoutService } from './campaign-checkout.service';
import { environment } from '../../../../environments/environment';

describe('CampaignCheckoutService', () => {
  let service: CampaignCheckoutService;
  let api: { campaignControllerCheckout: ReturnType<typeof vi.fn>; campaignControllerPaymentStatus: ReturnType<typeof vi.fn> };
  let fake: FakeSocket;
  let flw: ReturnType<typeof vi.fn> & { opts?: any; modal?: { close: ReturnType<typeof vi.fn> } };

  const cardCheckout = {
    data: {
      status: 'payment_required',
      budget: 60000,
      balance: 25000,
      amount: 35000,
      reference: 'cmp-7-abc',
      provider: 'flutterwave',
      accessCode: null,
      authorizationUrl: null,
      email: 'brand@x.com',
    },
  };

  beforeEach(() => {
    api = {
      campaignControllerCheckout: vi.fn(() => of(cardCheckout)),
      campaignControllerPaymentStatus: vi.fn(() => of({ data: { paymentStatus: 'awaiting_payment' } })),
    };
    TestBed.configureTestingModule({ providers: [{ provide: CampaignService, useValue: api }] });
    const socket = TestBed.inject(SocketService);
    fake = new FakeSocket();
    (socket as any).createSocket = () => fake;
    socket.connectRealtime('tok');
    service = TestBed.inject(CampaignCheckoutService);
    service.pollEveryMs = 50;
    service.confirmTimeoutMs = 400;

    environment.flutterwavePublicKey = 'FLWPUBK_TEST-spec';
    flw = Object.assign(
      vi.fn((opts: any) => {
        flw.opts = opts;
        flw.modal = { close: vi.fn() };
        return flw.modal;
      }),
      {},
    );
    (globalThis as any).FlutterwaveCheckout = flw;
  });

  afterEach(() => {
    delete (globalThis as any).FlutterwaveCheckout;
    delete (globalThis as any).PaystackPop;
  });

  it('is done in one step when the wallet covers it (no card window)', async () => {
    api.campaignControllerCheckout.mockReturnValueOnce(of({ data: { status: 'paid', alreadyPaid: false, budget: 60000 } }));
    const steps: string[] = [];
    await expect(service.pay(7, (s) => steps.push(s))).resolves.toBe('paid');
    expect(flw).not.toHaveBeenCalled();
    expect(steps).toEqual(['starting']);
  });

  it('opens Flutterwave for exactly the server-prepared shortfall, in naira, under the server reference', async () => {
    const pending = service.pay(7);
    await vi.waitFor(() => expect(flw).toHaveBeenCalled());
    expect(flw.opts).toMatchObject({ public_key: 'FLWPUBK_TEST-spec', amount: 35000, tx_ref: 'cmp-7-abc', customer: { email: 'brand@x.com' }, currency: 'NGN' });
    flw.opts.onclose(true);
    await expect(pending).resolves.toBe('cancelled');
  });

  it('closes the Flutterwave window once the payer finishes, and a later close is not a cancel', async () => {
    const steps: string[] = [];
    const pending = service.pay(7, (s) => steps.push(s));
    await vi.waitFor(() => expect(flw).toHaveBeenCalled());
    flw.opts.callback({ status: 'successful', tx_ref: 'cmp-7-abc' });
    flw.opts.onclose(false);
    expect(flw.modal!.close).toHaveBeenCalled();
    await vi.waitFor(() => expect(steps).toContain('confirming'));
    fake.serverEmit(RealtimeEvent.CampaignUpdated, { campaignId: 7, payment: 'paid' });
    await expect(pending).resolves.toBe('paid');
  });

  it('opens Paystack (kobo) when the server says the payment was prepared with Paystack', async () => {
    environment.paystackPublicKey = 'pk_test_spec';
    const paystack: any = { setup: vi.fn((opts: any) => ((paystack.opts = opts), { openIframe: vi.fn() })) };
    (globalThis as any).PaystackPop = paystack;
    api.campaignControllerCheckout.mockReturnValueOnce(of({ data: { ...cardCheckout.data, provider: 'paystack' } }));
    const pending = service.pay(7);
    await vi.waitFor(() => expect(paystack.setup).toHaveBeenCalled());
    expect(paystack.opts).toMatchObject({ key: 'pk_test_spec', amount: 3500000, ref: 'cmp-7-abc' });
    expect(flw).not.toHaveBeenCalled();
    paystack.opts.onClose();
    await expect(pending).resolves.toBe('cancelled');
  });

  it('after the card, waits for the server: the live push confirms it', async () => {
    const steps: string[] = [];
    const pending = service.pay(7, (s) => steps.push(s));
    await vi.waitFor(() => expect(flw).toHaveBeenCalled());
    flw.opts.callback({ reference: 'cmp-7-abc' });
    await vi.waitFor(() => expect(steps).toContain('confirming'));
    fake.serverEmit(RealtimeEvent.CampaignUpdated, { campaignId: 99, payment: 'paid' }); // someone else's campaign
    fake.serverEmit(RealtimeEvent.CampaignUpdated, { campaignId: 7, payment: 'paid' });
    await expect(pending).resolves.toBe('paid');
    expect(steps).toEqual(['starting', 'card', 'confirming']);
  });

  it('falls back to polling when the push never comes', async () => {
    api.campaignControllerPaymentStatus
      .mockReturnValueOnce(of({ data: { paymentStatus: 'awaiting_payment' } }))
      .mockReturnValue(of({ data: { paymentStatus: 'paid' } }));
    const pending = service.pay(7);
    await vi.waitFor(() => expect(flw).toHaveBeenCalled());
    flw.opts.callback({});
    await expect(pending).resolves.toBe('paid');
  });

  it('reports pending (not failure) if confirmation takes too long', async () => {
    const pending = service.pay(7);
    await vi.waitFor(() => expect(flw).toHaveBeenCalled());
    flw.opts.callback({});
    await expect(pending).resolves.toBe('pending');
  });

  it('never treats the popup alone as proof of payment', async () => {
    const pending = service.pay(7);
    await vi.waitFor(() => expect(flw).toHaveBeenCalled());
    flw.opts.callback({ status: 'success' });
    await expect(pending).resolves.toBe('pending'); // no server confirmation arrived
  });

  it('fails clearly when the payment script cannot be loaded', async () => {
    delete (globalThis as any).FlutterwaveCheckout;
    vi.useFakeTimers();
    const outcome = service.pay(7);
    const settled = expect(outcome).rejects.toThrow('payment window could not load');
    await vi.advanceTimersByTimeAsync(16000);
    await settled;
    vi.useRealTimers();
  });
});
