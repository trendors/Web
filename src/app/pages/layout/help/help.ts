import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  AboutOption, AboutRef, isTopic, MAX_BODY, MAX_FILES, parseAbout, STATUS_TEXT, SupportService, SupportSummary, SupportTopic, TOPICS,
} from '../../../core/services/support/support.service';
import { errText } from '../package-campaign/package-format';

/**
 * Help & messages: the person's conversations with Trendors, and a form to start one. A link can open the form
 * ready to go, e.g. /home/help?new=1&topic=campaign&about=collaboration:12 from a collaboration page.
 */
@Component({
  selector: 'app-help',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  styleUrl: '../package-campaign/package.shared.scss',
  styles: [`
    .topics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 8px; }
    .topic { text-align: left; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); padding: 10px 12px; cursor: pointer; font: inherit; color: var(--text); display: flex; flex-direction: column; gap: 2px; }
    .topic b { font-size: var(--fs-secondary); }
    .topic small { color: var(--muted); font-size: var(--fs-caption); }
    .topic.on { border-color: var(--accent); background: var(--accent-soft); }
    textarea, select { width: 100%; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; font: inherit; font-size: var(--fs-input); background: var(--surface); color: var(--text); box-sizing: border-box; }
    textarea { min-height: 140px; resize: vertical; }
    .conv { display: flex; gap: 12px; align-items: center; }
    .conv-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .conv-main b { font-size: var(--fs-secondary); }
    .conv-main .prev { color: var(--muted); font-size: var(--fs-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); flex: none; }
    .picked { display: flex; gap: 6px; flex-wrap: wrap; }
    .picked span { font-size: var(--fs-caption); padding: 3px 8px; border-radius: 999px; background: var(--surface-2, #f3f4f6); display: inline-flex; gap: 6px; align-items: center; }
    .picked button { border: 0; background: none; cursor: pointer; color: var(--muted); padding: 0; font: inherit; }
    .file-btn { position: relative; overflow: hidden; align-self: flex-start; }
    .file-btn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  `],
  template: `
    <div class="pc">
      <header class="pc__head">
        <div>
          <h1>Help &amp; messages</h1>
          <p>Ask Trendors about a payment, a campaign, your account, or report someone. We usually reply within a day, and you'll get a notification and an email.</p>
        </div>
        @if (!composing()) { <button class="btn btn--primary" type="button" (click)="openForm()">New message</button> }
      </header>

      @if (composing()) {
        <section class="card">
          <h2>New message</h2>
          <div class="f">
            What is it about?
            <div class="topics" role="radiogroup" aria-label="Topic">
              @for (t of topics; track t.value) {
                <button type="button" class="topic" role="radio" [class.on]="topic() === t.value" [attr.aria-checked]="topic() === t.value" (click)="topic.set(t.value)">
                  <b>{{ t.label }}</b><small>{{ t.hint }}</small>
                </button>
              }
            </div>
          </div>
          @if (aboutOptions().length) {
            <label class="f">
              Which campaign or collaboration? <span class="hint">(optional)</span>
              <select (change)="aboutKey.set($any($event.target).value)">
                <option value="" [selected]="!aboutKey()">None in particular</option>
                @for (o of aboutOptions(); track o.type + o.id) { <option [value]="o.type + ':' + o.id" [selected]="aboutKey() === o.type + ':' + o.id">{{ o.label }}</option> }
              </select>
            </label>
          }
          <label class="f">
            Your message
            <textarea [(ngModel)]="message" [maxlength]="maxBody" placeholder="Tell us what happened and what you expected. Include amounts and dates if it's about money."></textarea>
          </label>
          @if (files().length) {
            <div class="picked">
              @for (f of files(); track $index) { <span>{{ f.name }} <button type="button" (click)="drop($index)" [attr.aria-label]="'Remove ' + f.name">✕</button></span> }
            </div>
          }
          @if (files().length < maxFiles) {
            <span class="btn btn--sm file-btn">Add screenshot ({{ files().length }} of {{ maxFiles }})<input type="file" accept="image/*" (change)="pick($event)" [disabled]="sending()" /></span>
          }
          <p class="hint">Screenshots are private: only you and the Trendors team can see them. Never send your password or PIN.</p>
          @if (formError()) { <p class="note note--bad" role="alert">{{ formError() }}</p> }
          <div class="row row--end">
            <button type="button" class="btn" (click)="closeForm()" [disabled]="sending()">Cancel</button>
            <button type="button" class="btn btn--primary" (click)="send()" [disabled]="sending() || !topic() || !message.trim()">{{ sending() ? status() : 'Send message' }}</button>
          </div>
        </section>
      }

      <section class="card list-card">
        <h2>Your conversations</h2>
        @if (loading()) {
          <p class="empty">Loading…</p>
        } @else if (error()) {
          <p class="empty" role="alert">{{ error() }}</p>
        } @else if (!conversations().length) {
          <p class="empty">No messages yet. If something isn't right, send us a message.</p>
        } @else {
          <ul class="tap-list">
            @for (c of conversations(); track c.id) {
              <li>
                <a class="tap-row conv" [routerLink]="['/home/help', c.id]">
                  @if (c.unread) { <span class="dot" aria-label="Unread reply"></span> }
                  <span class="conv-main">
                    <b>{{ c.topicLabel }}@if (c.about) { · {{ c.about.label }} }</b>
                    <span class="prev">{{ c.lastPreview }}</span>
                  </span>
                  <span class="hint">{{ c.lastMessageAt | date: 'd MMM' }}</span>
                  <span class="pill" [class.pill--amber]="c.status === 'open'" [class.pill--blue]="c.status === 'replied'" [class.pill--green]="c.status === 'resolved'">{{ statusText[c.status] }}</span>
                </a>
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `,
})
export class Help implements OnInit {
  private readonly api = inject(SupportService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly topics = TOPICS;
  readonly statusText = STATUS_TEXT;
  readonly maxBody = MAX_BODY;
  readonly maxFiles = MAX_FILES;

  readonly loading = signal(true);
  readonly error = signal('');
  readonly conversations = signal<SupportSummary[]>([]);

  readonly composing = signal(false);
  readonly topic = signal<SupportTopic | null>(null);
  readonly aboutOptions = signal<AboutOption[]>([]);
  readonly aboutKey = signal('');
  readonly about = computed<AboutRef | null>(() => parseAbout(this.aboutKey()));
  readonly files = signal<File[]>([]);
  readonly sending = signal(false);
  readonly status = signal('Sending…');
  readonly formError = signal('');
  message = '';

  async ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    if (q.get('new')) {
      this.openForm();
      const t = q.get('topic');
      if (isTopic(t)) this.topic.set(t);
      const a = parseAbout(q.get('about'));
      if (a) this.aboutKey.set(`${a.type}:${a.id}`);
    }
    await this.load();
  }

  async load() {
    try {
      const r = await this.api.mine();
      this.conversations.set(r?.conversations ?? []);
      this.error.set('');
    } catch (e) {
      this.error.set(errText(e, 'Could not load your messages.'));
    } finally {
      this.loading.set(false);
    }
  }

  openForm() {
    this.composing.set(true);
    if (!this.aboutOptions().length) this.api.aboutOptions().then((o) => this.aboutOptions.set(o ?? [])).catch(() => undefined);
  }
  closeForm() {
    this.composing.set(false);
    this.formError.set('');
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  pick(e: Event) {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f && this.files().length < MAX_FILES) this.files.update((l) => [...l, f]);
  }
  drop(i: number) { this.files.update((l) => l.filter((_, j) => j !== i)); }

  async send() {
    const topic = this.topic();
    const message = this.message.trim();
    if (!topic || !message) return;
    this.sending.set(true);
    this.formError.set('');
    try {
      const ids: string[] = [];
      for (const [i, f] of this.files().entries()) {
        this.status.set(`Uploading screenshot ${i + 1} of ${this.files().length}…`);
        ids.push(await this.api.uploadScreenshot(f));
      }
      this.status.set('Sending…');
      const t = await this.api.start({ topic, message, about: this.about(), files: ids });
      this.router.navigate(['/home/help', t.id]);
    } catch (e) {
      this.formError.set(errText(e, 'Your message was not sent. Please try again.'));
    } finally {
      this.sending.set(false);
    }
  }
}
