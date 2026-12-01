import { loadPaystack } from './paystack-loader';

describe('loadPaystack', () => {
  afterEach(() => { delete (globalThis as any).PaystackPop; document.head.querySelectorAll('script[src*="paystack"]').forEach((s) => s.remove()); });

  it('does nothing when the popup is already there', async () => {
    (globalThis as any).PaystackPop = { setup: () => undefined };
    await loadPaystack();
    expect(document.head.querySelector('script[src*="paystack"]')).toBeNull();
  });

  it('adds the script once, however many times it is asked for', async () => {
    const a = loadPaystack();
    const b = loadPaystack();
    const scripts = document.head.querySelectorAll('script[src*="paystack"]');
    expect(scripts.length).toBe(1);
    (globalThis as any).PaystackPop = { setup: () => undefined };
    (scripts[0] as HTMLScriptElement).onload!(new Event('load'));
    await expect(Promise.all([a, b])).resolves.toBeDefined();
  });

  it('gives up after a while if the script never answers', async () => {
    vi.useFakeTimers();
    const p = loadPaystack(document, 1000);
    const settled = expect(p).rejects.toThrow('could not load');
    await vi.advanceTimersByTimeAsync(1001);
    await settled;
    expect(document.head.querySelector('script[src*="paystack"]')).toBeNull();
    vi.useRealTimers();
  });
});

