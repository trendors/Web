import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ToastService } from '../../../../components/toast/toast.service';
import { CampaignMaterial, CampaignMaterials, MaterialUse } from '../../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../../core/services/package/package-campaign.service';
import { kindOf, sendDraft, videoSeconds } from '../draft-upload';
import { errText } from '../package-format';

/** Photos keep their format (a PNG logo keeps its transparency); HEIC is left out because not every browser shows it. */
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MATERIAL_ACCEPT = 'image/jpeg,image/png,image/webp,video/*';

/** Why this file cannot be added, or null when it can. */
export function materialProblem(file: Pick<File, 'type' | 'name' | 'size'>, seconds: number | null, limits: { maxImageMb: number; maxVideoMb: number; maxSeconds: number }): string | null {
  const kind = kindOf(file);
  const mb = file.size / 1024 / 1024;
  if (kind === 'image' && !IMAGE_TYPES.includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) return `${file.name}: use a JPG, PNG or WebP photo.`;
  if (!kind) return `${file.name}: add a photo or a video.`;
  if (kind === 'image' && mb > limits.maxImageMb) return `${file.name} is ${mb.toFixed(0)} MB. Photos can be up to ${limits.maxImageMb} MB.`;
  if (kind === 'video' && mb > limits.maxVideoMb) return `${file.name} is ${mb.toFixed(0)} MB. Videos can be up to ${limits.maxVideoMb} MB.`;
  if (kind === 'video' && seconds != null && seconds > limits.maxSeconds + 0.5) return `${file.name} is ${Math.round(seconds)} seconds. Videos can be up to ${limits.maxSeconds} seconds.`;
  return null;
}

type Uploading = { key: number; name: string; progress: number; cancel?: () => void };

/**
 * The brief's photos and short videos. For the brand: add (straight to private storage), a note on each, whether
 * creators may use it in their post, and remove. For creators: look, and download what they may use. What each
 * person sees is decided by the server.
 */
@Component({
  selector: 'app-campaign-materials',
  standalone: true,
  // Nothing to show (no files, not the brand's to edit): the element hides, so a card around it does too.
  host: { '[hidden]': '!visible()' },
  template: `
    @if (!data() && failed()) {
      <p class="mat__hint mat__hint--bad"><i class="ti ti-alert-triangle" aria-hidden="true"></i> Photos and videos could not load. <button type="button" class="link" (click)="load()">Try again</button></p>
    }
    @if (data(); as d) {
      @if (visible()) {
        <div class="mat">
          @if (heading()) { <span class="mat__label">Photos and videos</span> }
          @if (d.access === 'browsing' && d.afterAccept) {
            <p class="mat__hint"><i class="ti ti-lock" aria-hidden="true"></i> The brand shared {{ d.total }} {{ d.total === 1 ? 'photo or video' : 'photos or videos' }} for this campaign. You'll see them once you accept.</p>
          } @else if (d.removed; as r) {
            <p class="mat__hint"><i class="ti ti-clock" aria-hidden="true"></i> {{ r.count }} {{ r.count === 1 ? 'photo or video was' : 'photos and videos were' }} removed {{ r.afterDays }} days after this campaign ended.</p>
          } @else {
            @if (d.editable) {
              <p class="mat__hint">Show creators the product, the look you want, or files to put in their post (your logo, product shots, footage). Up to {{ d.max }}: photos up to 10 MB, videos up to 60 seconds.</p>
            }
            <ul class="mat__grid">
              @for (m of d.items; track m.id) {
                <li class="mat__item">
                  <button type="button" class="mat__thumb" (click)="open.set(m)" [attr.aria-label]="'Open ' + (m.kind === 'video' ? 'video' : 'photo') + (m.note ? ': ' + m.note : '')">
                    <img [src]="m.thumb" alt="" loading="lazy" />
                    @if (m.kind === 'video') { <span class="mat__play"><i class="ti ti-player-play-filled" aria-hidden="true"></i>@if (m.duration) { {{ secs(m.duration) }} }</span> }
                    @if (m.use === 'use') { <span class="mat__badge">Use in your post</span> }
                  </button>
                  @if (d.editable) {
                    <textarea class="mat__note" rows="2" cols="1" maxlength="300" placeholder="What is this? e.g. The new bottle, show the label" [value]="m.note ?? ''" (blur)="saveNote(m, $any($event.target).value)" aria-label="Note for creators"></textarea>
                    <div class="mat__row">
                      <select [value]="m.use" (change)="saveUse(m, $any($event.target).value)" aria-label="What creators may do with it">
                        <option value="reference">Reference</option>
                        <option value="use">Use in post</option>
                      </select>
                      <button type="button" class="mat__x" (click)="remove(m)" [disabled]="busy() === m.id" aria-label="Remove"><i class="ti ti-trash" aria-hidden="true"></i></button>
                    </div>
                  } @else {
                    @if (m.note) { <p class="mat__cap">{{ m.note }}</p> }
                    @if (m.download) { <a class="mat__dl" [href]="m.download" rel="noopener"><i class="ti ti-download" aria-hidden="true"></i> Download</a> }
                  }
                </li>
              }
              @for (u of uploading(); track u.key) {
                <li class="mat__item mat__item--up" aria-live="polite">
                  <div class="mat__thumb mat__thumb--up"><span>{{ u.progress }}%</span><div class="mat__bar" [style.width.%]="u.progress"></div></div>
                  <p class="mat__cap">{{ u.name }}</p>
                  @if (u.cancel) { <button type="button" class="link" (click)="u.cancel()">Cancel</button> }
                </li>
              }
            </ul>
            @if (d.editable && d.items.length + uploading().length < d.max) {
              <label class="mat__add">
                <input type="file" [accept]="accept" multiple (change)="pick($event)" />
                <i class="ti ti-photo-plus" aria-hidden="true"></i> Add photos or videos
                <small>{{ d.items.length }} of {{ d.max }}</small>
              </label>
            }
            @if (d.removeOn) {
              <p class="mat__hint"><i class="ti ti-clock" aria-hidden="true"></i> This campaign has ended. These files will be removed on {{ day(d.removeOn) }}@if (d.access !== 'manage') {, so download what you need before then}.</p>
            }
            @if (!d.editable && d.access === 'accepted' && hasUse()) {
              <p class="mat__hint">Files marked "Use in your post" are yours to put in this campaign's posts. The rest are to show you what the brand wants.</p>
            }
          }
        </div>
      }
    }

    @if (open(); as m) {
      <div class="mat__view" role="dialog" aria-modal="true" aria-label="Photo or video" (click)="open.set(null)" (keydown.escape)="open.set(null)" tabindex="-1">
        <div class="mat__view-in" (click)="$event.stopPropagation()">
          @if (m.kind === 'video') { <video [src]="m.url" controls autoplay playsinline></video> } @else { <img [src]="m.url" [alt]="m.note ?? 'Campaign photo'" /> }
          <div class="mat__view-bar">
            <p>@if (m.use === 'use') { <strong>Use in your post.</strong> } {{ m.note }}</p>
            @if (m.download) { <a class="mat__dl" [href]="m.download" rel="noopener"><i class="ti ti-download" aria-hidden="true"></i> Download</a> }
            <button type="button" class="mat__close" (click)="open.set(null)" aria-label="Close"><i class="ti ti-x" aria-hidden="true"></i></button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host([hidden]) { display: none !important; }
    .mat { display: grid; gap: 8px; font-size: var(--fs-secondary); }
    .mat__label { color: var(--muted); font-size: var(--fs-caption); font-weight: 600; text-transform: uppercase; letter-spacing: .03em; }
    .mat__hint--bad { color: var(--danger); button { font: inherit; color: var(--primary); background: none; border: 0; padding: 0; cursor: pointer; text-decoration: underline; } }
    .mat__hint { margin: 0; color: var(--muted); font-size: var(--fs-caption); line-height: 1.5; i { margin-right: 4px; } }
    .mat__grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 10px; }
    .mat__item { display: grid; gap: 6px; align-content: start; min-width: 0; }
    .mat__thumb { position: relative; display: block; width: 100%; aspect-ratio: 1; padding: 0; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--surface2, var(--surface)); cursor: pointer;
      img { width: 100%; height: 100%; object-fit: cover; display: block; } }
    .mat__thumb--up { display: grid; place-items: center; cursor: default; color: var(--muted); font-weight: 600; }
    .mat__bar { position: absolute; left: 0; bottom: 0; height: 4px; background: var(--primary); transition: width .2s; }
    .mat__play { position: absolute; left: 6px; bottom: 6px; display: inline-flex; align-items: center; gap: 3px; padding: 2px 7px; border-radius: 99px; background: rgba(0,0,0,.65); color: #fff; font-size: var(--fs-caption); }
    .mat__badge { position: absolute; left: 6px; top: 6px; padding: 2px 7px; border-radius: 99px; background: var(--success); color: #fff; font-size: 11px; font-weight: 600; }
    .mat__cap { margin: 0; color: var(--text2); font-size: var(--fs-caption); line-height: 1.4; white-space: pre-line; overflow-wrap: anywhere; }
    .mat__note { width: 100%; min-width: 0; box-sizing: border-box; resize: vertical; font: inherit; font-size: var(--fs-caption); padding: 6px 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); }
    .mat__row { display: flex; gap: 6px; align-items: center; select { flex: 1; width: 0; min-width: 0; font: inherit; font-size: var(--fs-caption); padding: 5px 6px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); } }
    .mat__x { border: 1px solid var(--border); background: var(--surface); color: var(--danger); border-radius: 8px; padding: 4px 8px; cursor: pointer; }
    .mat__dl { display: inline-flex; align-items: center; gap: 4px; color: var(--primary); font-size: var(--fs-caption); font-weight: 600; text-decoration: none; }
    .mat__add { display: inline-flex; align-items: center; gap: 8px; justify-self: start; padding: 8px 14px; border: 1px dashed var(--border-strong, var(--border)); border-radius: 10px; cursor: pointer; color: var(--text); font-weight: 600;
      input { position: absolute; width: 1px; height: 1px; opacity: 0; } small { color: var(--muted); font-weight: 400; } &:focus-within { outline: 2px solid var(--primary); } }
    .mat__view { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: rgba(0,0,0,.8); }
    .mat__view-in { display: grid; gap: 8px; max-width: min(960px, 100%); max-height: 100%;
      img, video { max-width: 100%; max-height: calc(100vh - 120px); border-radius: 10px; background: #000; justify-self: center; } }
    .mat__view-bar { display: flex; gap: 12px; align-items: center; color: #fff; p { margin: 0; flex: 1; font-size: var(--fs-secondary); } .mat__dl { color: #fff; } }
    .mat__close { border: 0; background: rgba(255,255,255,.15); color: #fff; border-radius: 99px; width: 34px; height: 34px; cursor: pointer; }
  `],
})
export class CampaignMaterialsView {
  private readonly api = inject(PackageCampaignService);
  private readonly toast = inject(ToastService);
  readonly campaignId = input.required<number>();
  /** Show the "Photos and videos" label (off where the page gives its own heading). */
  readonly heading = input(true);
  /** The brand's own form: if the list cannot load, say so and offer a retry instead of showing nothing. */
  readonly editor = input(false);
  readonly failed = signal(false);

  readonly accept = MATERIAL_ACCEPT;
  readonly data = signal<CampaignMaterials | null>(null);
  readonly uploading = signal<Uploading[]>([]);
  readonly busy = signal<number | null>(null);
  readonly open = signal<CampaignMaterial | null>(null);
  private seq = 0;
  readonly visible = computed(() => {
    const d = this.data();
    if (!d) return this.editor() && this.failed();
    return (d.editable || d.items.length > 0 || this.uploading().length > 0 || (d.access === 'browsing' && d.afterAccept && d.total > 0) || !!d.removed);
  });

  constructor() {
    effect(() => { const id = this.campaignId(); untracked(() => void this.load(id)); });
  }

  async load(id = this.campaignId()) {
    try { this.data.set(await this.api.materials(id)); this.failed.set(false); } catch { this.data.set(null); this.failed.set(true); }
  }

  hasUse() { return !!this.data()?.items.some((m) => m.use === 'use'); }
  day(iso: string) { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  secs(d: number) { const s = Math.round(d); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

  async pick(e: Event) {
    const inputEl = e.target as HTMLInputElement;
    const files = Array.from(inputEl.files ?? []);
    inputEl.value = '';
    const d = this.data();
    if (!d || !files.length) return;
    const room = d.max - d.items.length - this.uploading().length;
    if (files.length > room) this.toast.show(`You can add ${room} more. The first ${room} will be added.`, 'error', 5000);
    for (const f of files.slice(0, Math.max(0, room))) await this.upload(f);
  }

  private async upload(file: File) {
    const id = this.campaignId();
    const key = ++this.seq;
    const set = (patch: Partial<Uploading>) => this.uploading.update((l) => l.map((u) => (u.key === key ? { ...u, ...patch } : u)));
    this.uploading.update((l) => [...l, { key, name: file.name, progress: 0 }]);
    try {
      const ticket = await this.api.materialTicket(id);
      if (!ticket.available) throw new Error('Uploads are not available right now. Describe what you want in the brief instead.');
      const kind = kindOf(file);
      const seconds = kind === 'video' ? await videoSeconds(file) : null;
      const problem = materialProblem(file, seconds, ticket);
      if (problem) throw new Error(problem);
      const job = sendDraft(ticket.uploadUrl, kind!, ticket.params[kind!], file, (pct) => set({ progress: pct }), 'Upload failed. Check your connection and try again.');
      set({ cancel: job.cancel });
      const fileId = await job.done;
      const added = await this.api.addMaterial(id, { file_id: fileId, use: 'reference' });
      this.data.update((x) => (x ? { ...x, items: [...x.items, added], total: x.total + 1 } : x));
    } catch (e: any) {
      if (e?.message !== 'Upload cancelled.') this.toast.show(errText(e, 'Could not add the file.'), 'error', 6000);
    } finally {
      this.uploading.update((l) => l.filter((u) => u.key !== key));
    }
  }

  private replace(m: CampaignMaterial) { this.data.update((x) => (x ? { ...x, items: x.items.map((i) => (i.id === m.id ? m : i)) } : x)); }

  async saveNote(m: CampaignMaterial, value: string) {
    const note = value.trim();
    if (note === (m.note ?? '')) return;
    try { this.replace(await this.api.updateMaterial(this.campaignId(), m.id, { note })); }
    catch (e) { this.toast.show(errText(e, 'Could not save the note.'), 'error'); }
  }

  async saveUse(m: CampaignMaterial, use: MaterialUse) {
    if (use === m.use) return;
    try { this.replace(await this.api.updateMaterial(this.campaignId(), m.id, { use })); }
    catch (e) { this.toast.show(errText(e, 'Could not change it.'), 'error'); }
  }

  async remove(m: CampaignMaterial) {
    this.busy.set(m.id);
    try {
      await this.api.removeMaterial(this.campaignId(), m.id);
      this.data.update((x) => (x ? { ...x, items: x.items.filter((i) => i.id !== m.id), total: x.total - 1 } : x));
    } catch (e) {
      this.toast.show(errText(e, 'Could not remove it.'), 'error');
    } finally {
      this.busy.set(null);
    }
  }
}
