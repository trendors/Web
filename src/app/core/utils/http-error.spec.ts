import { HttpErrorResponse } from '@angular/common/http';
import { withReadableMessage } from './http-error';

const failed = (status: number, error: unknown = null) => withReadableMessage(new HttpErrorResponse({ status, error, url: 'http://localhost:6001/campaign?limit=5' }));

describe('withReadableMessage', () => {
  it('server unreachable: says so, without the URL or "Failed to fetch"', () => {
    const e = failed(0, new TypeError('Failed to fetch'));
    expect(e.message).toBe("We can't connect right now. Check your internet connection and try again.");
    expect(e.error).toBeNull();
    expect(e.status).toBe(0);
  });

  it("keeps the server's own reason, and its body", () => {
    expect(failed(400, { message: 'Offer is already accepted.', code: 'X' }).message).toBe('Offer is already accepted.');
    expect(failed(400, { message: 'Offer is already accepted.', code: 'X' }).error.code).toBe('X');
    expect(failed(400, { message: ['a is required', 'b is required'] }).message).toBe('a is required, b is required');
  });

  it('never shows a URL or status code when the server gave no reason', () => {
    for (const s of [404, 500, 502]) expect(failed(s, '<html>').message).not.toMatch(/http|localhost|\d{3}/i);
  });
});
