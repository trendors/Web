export const environment = {
  baseUrl: 'https://trendors.app',
  production: true,
  apiUrl: 'https://api.trendors.app',
  oauthApiUrl: 'https://api.trendors.app',
  // Paystack LIVE public key (pk_live_...). Must be set before a production
  // release; top-ups refuse to start while it is empty.
  paystackPublicKey: '',
  // Flutterwave LIVE public key (FLWPUBK-...): Dashboard → Settings → API Keys. Payments use
  // Flutterwave unless the API runs with PAYMENT_PROVIDER=paystack.
  flutterwavePublicKey: '',
};
