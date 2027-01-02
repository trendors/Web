import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { Help } from './help';
import { HelpThread } from './help-thread';
import { Contact } from '../../contact/contact';
import { SupportService, SupportThread, parseAbout } from '../../../core/services/support/support.service';
import { SocketService } from '../../../socket.service';

const thread = (over: Partial<SupportThread> = {}): SupportThread => ({
  id: 7, topic: 'payment', topicLabel: 'Payment or withdrawal', status: 'replied', startedBy: 'user', about: { type: 'campaign', id: 3, label: 'Campaign: Glow launch' },
  lastPreview: 'We see it', lastMessageAt: '2026-12-31T10:00:00Z', createdAt: '2026-12-31T09:00:00Z', unread: false, canWrite: true, closedReason: null,
  messages: [
    { id: 1, author: 'user', body: 'My top-up has not shown.', createdAt: '2026-12-31T09:00:00Z', files: [{ id: 'trendors/support/s-u1-1-abcdef', url: 'https://signed/x.jpg' }] },
    { id: 2, author: 'admin', body: 'We see it. It will show within the hour.', createdAt: '2026-12-31T10:00:00Z', files: [] },
  ],
  ...over,
});

const route = (params: Record<string, string> = {}, query: Record<string, string> = {}) =>
  ({ provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query) } } });

describe('parseAbout', () => {
  it('reads campaign:12 and collaboration:5, nothing else', () => {
    expect(parseAbout('campaign:12')).toEqual({ type: 'campaign', id: 12 });
    expect(parseAbout('collaboration:5')).toEqual({ type: 'collaboration', id: 5 });
    expect(parseAbout('user:5')).toBeNull();
    expect(parseAbout(null)).toBeNull();
  });
});

describe('Help & messages', () => {
  const setup = async (query: Record<string, string> = {}) => {
    const api = {
      mine: vi.fn(async () => ({ unread: 1, conversations: [{ ...thread(), unread: true }] })),
      aboutOptions: vi.fn(async () => [{ type: 'collaboration', id: 5, label: 'Collaboration: Glow launch' }]),
      uploadScreenshot: vi.fn(async () => 'trendors/support/s-u1-1-abcdef'),
      start: vi.fn(async () => thread({ id: 9 })),
    };
    TestBed.configureTestingModule({ imports: [Help], providers: [provideRouter([]), route({}, query), { provide: SupportService, useValue: api }] });
    const f = TestBed.createComponent(Help);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await f.componentInstance.ngOnInit();
    await Promise.resolve();
    f.detectChanges();
    return { f, cmp: f.componentInstance, api, navigate, el: f.nativeElement as HTMLElement };
  };

  it('lists conversations with what they are about, status, and an unread dot', async () => {
    const { el } = await setup();
    const row = el.querySelector('.tap-row')!;
    expect(row.textContent).toContain('Payment or withdrawal · Campaign: Glow launch');
    expect(row.textContent).toContain('Trendors replied');
    expect(row.querySelector('.dot')).not.toBeNull();
    expect(el.querySelector('.topics')).toBeNull();
  });

  it('a link from a collaboration opens the form ready: topic and collaboration picked', async () => {
    const { cmp, el, f } = await setup({ new: '1', topic: 'campaign', about: 'collaboration:5' });
    f.detectChanges();
    expect(cmp.topic()).toBe('campaign');
    expect(cmp.about()).toEqual({ type: 'collaboration', id: 5 });
    expect(el.querySelector('.topic.on')!.textContent).toContain('Campaign or collaboration');
    expect((el.querySelector('select') as HTMLSelectElement).value).toBe('collaboration:5');
  });

  it('uploads screenshots first, sends, then opens the new conversation', async () => {
    const { cmp, api, navigate } = await setup({ new: '1', topic: 'payment' });
    cmp.message = '  My withdrawal failed  ';
    cmp.files.set([new File(['x'], 'shot.png', { type: 'image/png' })]);
    await cmp.send();
    expect(api.uploadScreenshot).toHaveBeenCalledTimes(1);
    expect(api.start).toHaveBeenCalledWith({ topic: 'payment', message: 'My withdrawal failed', about: null, files: ['trendors/support/s-u1-1-abcdef'] });
    expect(navigate).toHaveBeenCalledWith(['/home/help', 9]);
  });

  it('shows why a message was refused, e.g. too many open', async () => {
    const { cmp, api, f, el } = await setup({ new: '1', topic: 'other' });
    api.start.mockRejectedValueOnce({ error: { message: 'You already have 3 open conversations.' } });
    cmp.message = 'hi';
    await cmp.send();
    f.detectChanges();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('3 open conversations');
  });
});

describe('a conversation', () => {
  const setup = async (t = thread()) => {
    const incoming = new Subject<any>();
    const api = {
      thread: vi.fn(async () => t), refreshUnread: vi.fn(),
      write: vi.fn(async () => thread({ status: 'open' })), resolve: vi.fn(async () => thread({ status: 'resolved' })), uploadScreenshot: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [HelpThread],
      providers: [provideRouter([]), route({ id: '7' }), { provide: SupportService, useValue: api }, { provide: SocketService, useValue: { on: () => incoming } }],
    });
    const f = TestBed.createComponent(HelpThread);
    await f.componentInstance.ngOnInit();
    f.detectChanges();
    return { f, cmp: f.componentInstance, api, incoming, el: f.nativeElement as HTMLElement };
  };

  it('shows the messages, who wrote them, and screenshots', async () => {
    const { el } = await setup();
    const msgs = [...el.querySelectorAll('.msg')];
    expect(msgs.map((m) => m.querySelector('.who')!.textContent!.split(' · ')[0])).toEqual(['You', 'Trendors team']);
    expect(msgs[0].classList).toContain('msg--me');
    expect(el.querySelector('.shots img')!.getAttribute('src')).toBe('https://signed/x.jpg');
    expect(el.textContent).toContain('Trendors replied');
  });

  it('a reply to this conversation arriving live reloads it; others do not', async () => {
    const { api, incoming } = await setup();
    const before = api.thread.mock.calls.length;
    incoming.next({ type: 'SUPPORT_REPLY', data: { conversationId: 8 } });
    incoming.next({ type: 'OFFER_RECEIVED', data: {} });
    expect(api.thread.mock.calls.length).toBe(before);
    incoming.next({ type: 'SUPPORT_REPLY', data: { conversationId: 7 } });
    expect(api.thread.mock.calls.length).toBe(before + 1);
  });

  it('sends a reply and clears the box', async () => {
    const { cmp, api, f, el } = await setup();
    cmp.view!.draft = 'Still not there';
    await cmp.send({ message: 'Still not there', files: [] });
    f.detectChanges();
    expect(api.write).toHaveBeenCalledWith(7, { message: 'Still not there', files: [] });
    expect(cmp.view!.draft).toBe('');
    expect(el.textContent).toContain('We usually reply within a day');
  });

  it('closed for good: no reply box, and why', async () => {
    const { el } = await setup(thread({ status: 'resolved', canWrite: false, closedReason: 'This conversation was closed more than 7 days ago. Start a new one.' }));
    expect(el.querySelector('textarea')).toBeNull();
    expect(el.textContent).toContain('Start a new one');
  });
});

describe('Contact (signed out)', () => {
  const setup = async (params: Record<string, string> = {}) => {
    const api = {
      contact: vi.fn(async () => ({ ok: true })),
      guestThread: vi.fn(async () => thread({ startedBy: 'guest' })),
      guestWrite: vi.fn(async () => thread()),
    };
    TestBed.configureTestingModule({ imports: [Contact], providers: [provideRouter([]), route(params), { provide: SupportService, useValue: api }] });
    const f = TestBed.createComponent(Contact);
    await f.componentInstance.ngOnInit();
    f.detectChanges();
    return { f, cmp: f.componentInstance, api, el: f.nativeElement as HTMLElement };
  };

  it('sends the form and says the reply comes by email; the private link never shows', async () => {
    const { cmp, api, f, el } = await setup();
    Object.assign(cmp, { name: ' Chi ', email: ' chi@mail.com ', topic: 'account', message: ' I cannot sign in ' });
    await cmp.send();
    f.detectChanges();
    expect(api.contact).toHaveBeenCalledWith({ name: 'Chi', email: 'chi@mail.com', topic: 'account', message: 'I cannot sign in' });
    expect(el.textContent).toContain("We'll reply by email");
  });

  it('the emailed link opens the conversation, without screenshots or "sorted" button', async () => {
    const { api, el } = await setup({ token: 'abcdefghijklmnopqrstuvwxyz' });
    expect(api.guestThread).toHaveBeenCalledWith('abcdefghijklmnopqrstuvwxyz');
    expect(el.querySelectorAll('.msg')).toHaveLength(2);
    expect(el.querySelector('.file-btn')).toBeNull();
    expect(el.textContent).not.toContain('My problem is sorted');
  });

  it('an old link says to use the newest email', async () => {
    const api = { contact: vi.fn(), guestWrite: vi.fn(), guestThread: vi.fn(async () => { throw { error: { message: 'This link has expired. Use the link in our most recent email, or send a new message.' } }; }) };
    TestBed.configureTestingModule({ imports: [Contact], providers: [provideRouter([]), route({ token: 'old-link-old-link-old-link' }), { provide: SupportService, useValue: api }] });
    const f = TestBed.createComponent(Contact);
    await f.componentInstance.ngOnInit();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('most recent email');
    expect(el.textContent).toContain('Send a new message');
  });
});
