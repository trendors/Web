import { Component, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SupportThreadView, ThreadSend } from '../../components/support-thread/support-thread';
import { MAX_BODY, SupportService, SupportThread, SupportTopic, TOPICS } from '../../core/services/support/support.service';
import { errText } from '../layout/package-campaign/package-format';

/**
 * Contact Trendors without signing in, for people locked out of their account. Replies arrive by email with a
 * private link (/contact/:token) that opens the conversation here; the link is never shown on screen.
 */
@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [FormsModule, RouterLink, SupportThreadView],
  styleUrl: '../layout/package-campaign/package.shared.scss',
  styles: [`
    :host { display: block; min-height: 100vh; background: var(--bg); padding: 24px 0; }
    .pc { max-width: 640px; }
    input, textarea, select { width: 100%; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; font: inherit; font-size: var(--fs-input); background: var(--surface); color: var(--text); box-sizing: border-box; }
    textarea { min-height: 140px; resize: vertical; }
  `],
  template: `
    <div class="pc">
      <a class="btn btn--sm" routerLink="/login" style="align-self:flex-start">← Back to sign in</a>
      @if (token) {
        <header class="pc__head"><div><h1>Your message to Trendors</h1></div></header>
        @if (loading()) {
          <section class="card"><p class="empty">Loading…</p></section>
        } @else if (error()) {
          <section class="card"><p class="empty" role="alert">{{ error() }}</p><a class="btn" routerLink="/contact">Send a new message</a></section>
        } @else if (thread(); as t) {
          <app-support-thread [thread]="t" [sending]="sending()" [showResolve]="false" (send)="reply($event)" />
          @if (sendError()) { <p class="note note--bad" role="alert">{{ sendError() }}</p> }
        }
      } @else if (sent()) {
        <section class="card">
          <h2>Message sent</h2>
          <p class="note">We've emailed a copy to <b>{{ email }}</b>. We'll reply by email, usually within a day, with a link to continue the conversation.</p>
          <p class="hint">Can't find it? Check your spam folder.</p>
        </section>
      } @else {
        <header class="pc__head">
          <div>
            <h1>Contact Trendors</h1>
            <p>Can't sign in, or need help before you have an account? Send us a message and we'll reply by email. If you can sign in, use Help &amp; messages in the menu instead.</p>
          </div>
        </header>
        <section class="card">
          <label class="f">Your name <input [(ngModel)]="name" maxlength="120" autocomplete="name" /></label>
          <label class="f">Email address <input [(ngModel)]="email" type="email" maxlength="255" autocomplete="email" placeholder="The email on your Trendors account, if you have one" /></label>
          <label class="f">
            What is it about?
            <select [(ngModel)]="topic">
              @for (t of topics; track t.value) { <option [value]="t.value">{{ t.label }}</option> }
            </select>
          </label>
          <label class="f">Your message <textarea [(ngModel)]="message" [maxlength]="maxBody" placeholder="Tell us what's wrong. Never send your password or PIN."></textarea></label>
          @if (formError()) { <p class="note note--bad" role="alert">{{ formError() }}</p> }
          <div class="row row--end">
            <button type="button" class="btn btn--primary" (click)="send()" [disabled]="sending() || !name.trim() || !email.trim() || !message.trim()">{{ sending() ? 'Sending…' : 'Send message' }}</button>
          </div>
        </section>
      }
    </div>
  `,
})
export class Contact implements OnInit {
  private readonly api = inject(SupportService);
  private readonly route = inject(ActivatedRoute);
  @ViewChild(SupportThreadView) view?: SupportThreadView;

  readonly topics = TOPICS;
  readonly maxBody = MAX_BODY;
  token: string | null = null;

  readonly loading = signal(true);
  readonly error = signal('');
  readonly thread = signal<SupportThread | null>(null);
  readonly sending = signal(false);
  readonly sendError = signal('');
  readonly sent = signal(false);
  readonly formError = signal('');
  name = '';
  email = '';
  topic: SupportTopic = 'account';
  message = '';

  async ngOnInit() {
    this.token = this.route.snapshot.paramMap.get('token');
    if (!this.token) { this.loading.set(false); return; }
    try {
      this.thread.set(await this.api.guestThread(this.token));
    } catch (e) {
      this.error.set(errText(e, 'This link has expired. Use the link in our most recent email, or send a new message.'));
    } finally {
      this.loading.set(false);
    }
  }

  async send() {
    this.sending.set(true);
    this.formError.set('');
    try {
      await this.api.contact({ name: this.name.trim(), email: this.email.trim(), topic: this.topic, message: this.message.trim() });
      this.sent.set(true);
    } catch (e) {
      this.formError.set(errText(e, 'Your message was not sent. Please try again.'));
    } finally {
      this.sending.set(false);
    }
  }

  async reply(s: ThreadSend) {
    if (!this.token) return;
    this.sending.set(true);
    this.sendError.set('');
    try {
      this.thread.set(await this.api.guestWrite(this.token, s.message));
      this.view?.clear();
    } catch (e) {
      this.sendError.set(errText(e, 'Your message was not sent. Please try again.'));
    } finally {
      this.sending.set(false);
    }
  }
}
