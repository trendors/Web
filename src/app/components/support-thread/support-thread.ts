import { DatePipe } from '@angular/common';
import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAX_BODY, MAX_FILES, STATUS_TEXT, SupportThread } from '../../core/services/support/support.service';

/** What the reply box hands back: the text and any screenshot files picked. */
export interface ThreadSend { message: string; files: File[] }

/**
 * One conversation with Trendors: the messages, oldest first, and a reply box. The page around it loads and sends;
 * this only shows and collects. Screenshots are offered only where the page can upload them (signed in).
 */
@Component({
  selector: 'app-support-thread',
  standalone: true,
  imports: [DatePipe, FormsModule],
  styleUrl: '../../pages/layout/package-campaign/package.shared.scss',
  styles: [`
    .msgs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .msg { max-width: 85%; display: flex; flex-direction: column; gap: 4px; }
    .msg--me { align-self: flex-end; align-items: flex-end; }
    .bubble { padding: 10px 14px; border-radius: 14px; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; font-size: var(--fs-body); }
    .msg--me .bubble { background: var(--accent-soft); border-bottom-right-radius: 4px; }
    .msg--them .bubble { background: var(--surface-2, #f3f4f6); border-bottom-left-radius: 4px; }
    .who { font-size: var(--fs-caption); color: var(--muted); }
    .shots { display: flex; gap: 6px; flex-wrap: wrap; }
    .shots a img { width: 96px; height: 96px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); display: block; }
    textarea { width: 100%; min-height: 110px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; font: inherit; font-size: var(--fs-input); background: var(--surface); color: var(--text); resize: vertical; box-sizing: border-box; }
    .picked { display: flex; gap: 6px; flex-wrap: wrap; }
    .picked span { font-size: var(--fs-caption); padding: 3px 8px; border-radius: 999px; background: var(--surface-2, #f3f4f6); display: inline-flex; gap: 6px; align-items: center; }
    .picked button { border: 0; background: none; cursor: pointer; color: var(--muted); padding: 0; font: inherit; }
    .file-btn { position: relative; overflow: hidden; }
    .file-btn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  `],
  template: `
    <section class="card">
      <div class="spread">
        <div>
          <h2 style="margin:0">{{ thread.topicLabel }}</h2>
          @if (thread.about) { <p class="hint">{{ thread.about.label }}</p> }
        </div>
        <span class="pill" [class.pill--amber]="thread.status === 'open'" [class.pill--blue]="thread.status === 'replied'" [class.pill--green]="thread.status === 'resolved'">{{ statusText[thread.status] }}</span>
      </div>
      <ul class="msgs" aria-live="polite">
        @for (m of thread.messages; track m.id) {
          <li class="msg" [class.msg--me]="m.author !== 'admin'" [class.msg--them]="m.author === 'admin'">
            <span class="who">{{ m.author === 'admin' ? 'Trendors team' : 'You' }} · {{ m.createdAt | date: 'd MMM, h:mm a' }}</span>
            <div class="bubble">{{ m.body }}</div>
            @if (m.files.length) {
              <div class="shots">
                @for (f of m.files; track f.id) {
                  @if (f.url) { <a [href]="f.url" target="_blank" rel="noopener" title="Open screenshot"><img [src]="f.url" alt="Screenshot" loading="lazy" /></a> }
                }
              </div>
            }
          </li>
        }
      </ul>
      @if (thread.status === 'open') { <p class="hint">We usually reply within a day. You'll get a notification and an email when we do.</p> }
    </section>

    @if (thread.canWrite) {
      <section class="card">
        <label class="f">
          {{ thread.status === 'resolved' ? 'Write again to reopen this conversation' : 'Reply' }}
          <textarea [(ngModel)]="draft" [maxlength]="maxBody" placeholder="Write your message" [disabled]="sending"></textarea>
        </label>
        @if (files().length) {
          <div class="picked">
            @for (f of files(); track $index) { <span>{{ f.name }} <button type="button" (click)="drop($index)" [attr.aria-label]="'Remove ' + f.name">✕</button></span> }
          </div>
        }
        <div class="spread">
          <div class="btns">
            @if (canAttach && files().length < maxFiles) {
              <span class="btn btn--sm file-btn">Add screenshot<input type="file" accept="image/*" (change)="pick($event)" [disabled]="sending" /></span>
            }
            @if (thread.status !== 'resolved' && showResolve) {
              <button type="button" class="link" (click)="resolve.emit()" [disabled]="sending">My problem is sorted</button>
            }
          </div>
          <button type="button" class="btn btn--primary" (click)="submit()" [disabled]="sending || !draft.trim()">{{ sending ? 'Sending…' : 'Send' }}</button>
        </div>
      </section>
    } @else if (thread.closedReason) {
      <p class="note">{{ thread.closedReason }}</p>
    }
  `,
})
export class SupportThreadView {
  @Input({ required: true }) thread!: SupportThread;
  @Input() sending = false;
  @Input() canAttach = false;
  @Input() showResolve = true;
  @Output() send = new EventEmitter<ThreadSend>();
  @Output() resolve = new EventEmitter<void>();

  readonly statusText = STATUS_TEXT;
  readonly maxBody = MAX_BODY;
  readonly maxFiles = MAX_FILES;
  draft = '';
  readonly files = signal<File[]>([]);

  pick(e: Event) {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f && this.files().length < MAX_FILES) this.files.update((l) => [...l, f]);
  }
  drop(i: number) { this.files.update((l) => l.filter((_, j) => j !== i)); }

  submit() {
    const message = this.draft.trim();
    if (!message) return;
    this.send.emit({ message, files: this.files() });
  }

  /** The page calls this once a message went through. */
  clear() { this.draft = ''; this.files.set([]); }
}
