import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type SupportTopic = 'payment' | 'campaign' | 'account' | 'report' | 'other';
export type SupportStatus = 'open' | 'replied' | 'resolved';
export type AboutRef = { type: 'campaign' | 'collaboration'; id: number };

export const TOPICS: { value: SupportTopic; label: string; hint: string }[] = [
  { value: 'payment', label: 'Payment or withdrawal', hint: 'A top-up, payout, withdrawal or fee' },
  { value: 'campaign', label: 'Campaign or collaboration', hint: 'An offer, a draft, a post, or the other side' },
  { value: 'account', label: 'Account or login', hint: 'Signing in, your details, connected accounts' },
  { value: 'report', label: 'Report someone', hint: 'Fake accounts, scams, abuse' },
  { value: 'other', label: 'Something else', hint: 'Questions or ideas' },
];
export const MAX_FILES = 3;
export const MAX_BODY = 4000;

export interface SupportFile { id: string; url: string | null }
export interface SupportMessage { id: number; author: 'user' | 'admin' | 'guest'; body: string; createdAt: string; files: SupportFile[] }
export interface SupportSummary {
  id: number; topic: SupportTopic; topicLabel: string; status: SupportStatus; startedBy: 'user' | 'admin' | 'guest';
  about: { type: string; id: number; label: string } | null; lastPreview: string | null; lastMessageAt: string; createdAt: string; unread: boolean;
}
export interface SupportThread extends SupportSummary { canWrite: boolean; closedReason: string | null; messages: SupportMessage[]; name?: string | null }
export interface AboutOption { type: 'campaign' | 'collaboration'; id: number; label: string }
export type UploadTicket = { available: false } | { available: true; uploadUrl: string; params: Record<string, string | number>; maxMb: number; maxFiles: number };

/** Messages with Trendors: one conversation per concern. Signed-out people use the contact form and an emailed link. */
@Injectable({ providedIn: 'root' })
export class SupportService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  /** Conversations with a reply the person has not read, for the side menu. */
  readonly unread = signal(0);

  private get<T>(path: string) { return firstValueFrom(this.http.get<{ data: T }>(`${this.api}${path}`).pipe(map((r) => r?.data as T))); }
  private post<T>(path: string, body: unknown = {}) { return firstValueFrom(this.http.post<{ data: T }>(`${this.api}${path}`, body).pipe(map((r) => r?.data as T))); }

  async mine() {
    const r = await this.get<{ unread: number; conversations: SupportSummary[] }>('/support/conversations');
    this.unread.set(r?.unread ?? 0);
    return r;
  }
  /** Quietly refresh the unread count; never throws. */
  refreshUnread() { this.mine().catch(() => undefined); }
  aboutOptions() { return this.get<AboutOption[]>('/support/about-options'); }
  thread(id: number) { return this.get<SupportThread>(`/support/conversations/${id}`); }
  start(body: { topic: SupportTopic; message: string; about?: AboutRef | null; files?: string[] }) { return this.post<SupportThread>('/support/conversations', body); }
  write(id: number, body: { message: string; files?: string[] }) { return this.post<SupportThread>(`/support/conversations/${id}/messages`, body); }
  resolve(id: number) { return this.post<SupportThread>(`/support/conversations/${id}/resolve`); }
  uploadTicket() { return this.post<UploadTicket>('/support/upload-ticket'); }

  /** Sends one screenshot straight to private storage with a fresh signed permission; returns its id. */
  async uploadScreenshot(file: File): Promise<string> {
    const t = await this.uploadTicket();
    if (!t.available) throw new Error('Screenshots cannot be attached right now. Describe the problem in words instead.');
    if (file.size > t.maxMb * 1024 * 1024) throw new Error(`Screenshots can be up to ${t.maxMb} MB.`);
    const form = new FormData();
    for (const [k, v] of Object.entries(t.params)) form.append(k, String(v));
    form.append('file', file);
    const res = await fetch(t.uploadUrl, { method: 'POST', body: form });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.public_id) throw new Error(body?.error?.message ? `Upload failed: ${body.error.message}` : 'Upload failed. Check your connection and try again.');
    return String(body.public_id);
  }

  /* Contact form, for people who cannot sign in. */
  contact(body: { name: string; email: string; topic: SupportTopic; message: string }) { return this.post<{ ok: true }>('/contact', body); }
  guestThread(token: string) { return this.get<SupportThread>(`/contact/${encodeURIComponent(token)}`); }
  guestWrite(token: string, message: string) { return this.post<SupportThread>(`/contact/${encodeURIComponent(token)}/messages`, { message }); }
}

/** "about=collaboration:12" in a link, as a reference, or null. */
export function parseAbout(raw: string | null | undefined): AboutRef | null {
  const m = /^(campaign|collaboration):(\d+)$/.exec(String(raw ?? '').trim());
  return m ? { type: m[1] as AboutRef['type'], id: Number(m[2]) } : null;
}

export function isTopic(v: unknown): v is SupportTopic {
  return TOPICS.some((t) => t.value === v);
}

export const STATUS_TEXT: Record<SupportStatus, string> = { open: 'Waiting for Trendors', replied: 'Trendors replied', resolved: 'Resolved' };
