import { Component, DestroyRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SupportThreadView, ThreadSend } from '../../../components/support-thread/support-thread';
import { SupportService, SupportThread } from '../../../core/services/support/support.service';
import { RealtimeEvent, SocketService } from '../../../socket.service';
import { errText } from '../package-campaign/package-format';

/** One conversation with Trendors. A reply arriving while it is open shows at once. */
@Component({
  selector: 'app-help-thread',
  standalone: true,
  imports: [RouterLink, SupportThreadView],
  styleUrl: '../package-campaign/package.shared.scss',
  template: `
    <div class="pc">
      <a class="btn btn--sm" routerLink="/home/help" style="align-self:flex-start">← All messages</a>
      @if (loading()) {
        <section class="card"><p class="empty">Loading…</p></section>
      } @else if (error()) {
        <section class="card"><p class="empty" role="alert">{{ error() }}</p></section>
      } @else if (thread(); as t) {
        <app-support-thread [thread]="t" [sending]="sending()" [canAttach]="true" (send)="send($event)" (resolve)="resolve()" />
        @if (sendError()) { <p class="note note--bad" role="alert">{{ sendError() }}</p> }
      }
    </div>
  `,
})
export class HelpThread implements OnInit {
  private readonly api = inject(SupportService);
  private readonly route = inject(ActivatedRoute);
  private readonly socket = inject(SocketService);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild(SupportThreadView) view?: SupportThreadView;

  readonly loading = signal(true);
  readonly error = signal('');
  readonly sending = signal(false);
  readonly sendError = signal('');
  readonly thread = signal<SupportThread | null>(null);
  private id = 0;

  constructor() {
    this.socket.on<any>(RealtimeEvent.Notification).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((n) => {
      if (n?.type === 'SUPPORT_REPLY' && Number(n?.data?.conversationId) === this.id) this.load();
    });
  }

  async ngOnInit() {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    await this.load();
  }

  async load() {
    try {
      this.thread.set(await this.api.thread(this.id));
      this.error.set('');
      this.api.refreshUnread();
    } catch (e) {
      this.error.set(errText(e, 'Could not load this conversation.'));
    } finally {
      this.loading.set(false);
    }
  }

  async send(s: ThreadSend) {
    this.sending.set(true);
    this.sendError.set('');
    try {
      const files: string[] = [];
      for (const f of s.files) files.push(await this.api.uploadScreenshot(f));
      this.thread.set(await this.api.write(this.id, { message: s.message, files }));
      this.view?.clear();
    } catch (e) {
      this.sendError.set(errText(e, 'Your message was not sent. Please try again.'));
    } finally {
      this.sending.set(false);
    }
  }

  async resolve() {
    this.sending.set(true);
    try { this.thread.set(await this.api.resolve(this.id)); } catch (e) { this.sendError.set(errText(e)); } finally { this.sending.set(false); }
  }
}
