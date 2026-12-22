import { HttpErrorResponse } from '@angular/common/http';

/** What to tell the person when a request fails: the server's own reason if it gave one, never a URL or status code. */
export function httpErrorText(error: HttpErrorResponse): string {
  if (error.status === 0) return "We can't connect right now. Check your internet connection and try again.";
  if (error.status >= 500) return 'Something went wrong on our side. Please try again in a moment.';
  const sent = error.error?.message;
  const reason = Array.isArray(sent) ? sent.join(', ') : sent;
  return typeof reason === 'string' && reason.trim() ? reason : 'Something went wrong. Please try again.';
}

/**
 * Screens show `err.error.message` or `err.message`. Angular fills the second with "Http failure response for
 * http://…", and when the server cannot be reached the first is the browser's "Failed to fetch". Replace both.
 */
export function withReadableMessage(error: HttpErrorResponse): HttpErrorResponse {
  return Object.assign(error, { message: httpErrorText(error), ...(error.status === 0 ? { error: null } : {}) });
}
