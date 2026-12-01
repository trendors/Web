const SRC = 'https://js.paystack.co/v1/inline.js';
let loading: Promise<void> | null = null;

/**
 * Loads Paystack's popup script the first time a card payment is opened, instead of on every page
 * (it pulls in assets the browser blocks, which logged an error on each page load).
 * Resolves once `PaystackPop` exists; a failed load can be retried.
 */
export function loadPaystack(doc: Document = document, timeoutMs = 15000): Promise<void> {
  if (typeof (globalThis as any).PaystackPop?.setup === 'function') return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = SRC;
    script.async = true;
    const fail = () => {
      clearTimeout(timer);
      loading = null;
      script.remove();
      reject(new Error('The payment window could not load. Check your connection and try again.'));
    };
    // A blocked or stalled request may never fire load or error; give up after a while so the button recovers.
    const timer = setTimeout(fail, timeoutMs);
    // Once loaded, the PaystackPop check above answers; clearing the cache lets a later page reload it if it went missing.
    script.onload = () => { clearTimeout(timer); loading = null; resolve(); };
    script.onerror = fail;
    doc.head.appendChild(script);
  });
  return loading;
}
