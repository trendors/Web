export const environment = {
  production: false,
  baseUrl: 'http://localhost:4200',
  apiUrl: 'http://localhost:6001',
  // Host the X (Twitter) sign-in popup starts on. It must match the host of the callback URL the
  // API registers with X (127.0.0.1), or the session cookie is not sent back to the callback.
  oauthApiUrl: 'http://127.0.0.1:6001',
  paystackPublicKey: 'pk_test_77fa18fbe266d5a49fbc43e726bbfea8e4f224ea',
  // Flutterwave TEST public key (FLWPUBK_TEST-...), from the dashboard in Test mode.
  flutterwavePublicKey: 'FLWPUBK_TEST-589e1dbe8243b9c93a98fd36e9c108f8-X',
};
