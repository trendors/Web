import { Component, inject, input } from '@angular/core';
import { CampaignBrief } from '../../../../core/models/package/package.model';
import { ToastService } from '../../../../components/toast/toast.service';
import { platformName } from '../package-format';

/**
 * The brand's brief as a creator needs it while making the post: what it's about, what to say and avoid,
 * who to tag on each platform, hashtags, the link and promo code. Handles, hashtags and the code copy in one tap.
 */
@Component({
  selector: 'app-campaign-brief',
  standalone: true,
  template: `
    @let b = brief();
    <div class="brief">
      @if (b.description) { <p class="brief__desc">{{ b.description }}</p> }
      @if (b.sound; as s) {
        <div class="brief__row brief__sound"><span class="brief__label brief__label--ok">Use this sound</span>
          <div>
            <a class="brief__chip" [href]="s.url" target="_blank" rel="noopener noreferrer"><i class="ti ti-music" aria-hidden="true"></i> Open the sound <i class="ti ti-external-link" aria-hidden="true"></i></a>
            @if (s.example) { <a class="brief__chip" [href]="s.example" target="_blank" rel="noopener noreferrer"><i class="ti ti-player-play" aria-hidden="true"></i> See the example <i class="ti ti-external-link" aria-hidden="true"></i></a> }
            @if (s.vibe) { <p class="brief__hint"><strong>Vibe:</strong> {{ s.vibe }}</p> }
            <p class="brief__hint">@if (s.part) { Use {{ s.part }}. } @if (s.example) { Make your own version of the example. } Use this exact sound in your video (tap "Use this sound" on it), not a re-upload, so it counts for the artist.</p>
          </div>
        </div>
      }
      @if (b.dos) { <div class="brief__row"><span class="brief__label brief__label--ok">{{ b.type === 'product' ? 'Talking points' : 'Say or show' }}</span><p>{{ b.dos }}</p></div> }
      @if (b.requirements) { <div class="brief__row"><span class="brief__label brief__label--ok">Must-haves</span><p>{{ b.requirements }}</p></div> }
      @if (b.donts) { <div class="brief__row"><span class="brief__label brief__label--no">Avoid</span><p>{{ b.donts }}</p></div> }
      @if (handleList().length) {
        <div class="brief__row"><span class="brief__label">Tag the brand</span>
          <div class="brief__chips">
            @for (h of handleList(); track h.platform) {
              <button type="button" class="brief__chip" (click)="copy(h.handle)" [attr.aria-label]="'Copy ' + h.handle">{{ h.label }}: <strong>{{ h.handle }}</strong> <i class="ti ti-copy" aria-hidden="true"></i></button>
            }
          </div>
        </div>
      }
      @if (b.hashtags.length) {
        <div class="brief__row"><span class="brief__label">Hashtags</span>
          <div class="brief__chips">
            <button type="button" class="brief__chip" (click)="copy(b.hashtags.join(' '))" aria-label="Copy the hashtags"><strong>{{ b.hashtags.join(' ') }}</strong> <i class="ti ti-copy" aria-hidden="true"></i></button>
          </div>
        </div>
      }
      @if (b.link || b.promo_code) {
        <div class="brief__row"><span class="brief__label">Link &amp; code</span>
          <div class="brief__chips">
            @if (b.link) { <a class="brief__chip" [href]="b.link" target="_blank" rel="noopener noreferrer">{{ shortLink(b.link) }} <i class="ti ti-external-link" aria-hidden="true"></i></a> }
            @if (b.promo_code) { <button type="button" class="brief__chip" (click)="copy(b.promo_code)" [attr.aria-label]="'Copy code ' + b.promo_code">Code <strong>{{ b.promo_code }}</strong> <i class="ti ti-copy" aria-hidden="true"></i></button> }
          </div>
        </div>
      }
      @if (b.caption) {
        <div class="brief__row"><span class="brief__label">Suggested caption</span>
          <div><p>{{ b.caption }}</p><button type="button" class="brief__chip brief__copy" (click)="copy(b.caption)" aria-label="Copy the suggested caption">Copy caption <i class="ti ti-copy" aria-hidden="true"></i></button></div>
        </div>
      }
      @if (b.notes) { <div class="brief__row"><span class="brief__label">Notes</span><p>{{ b.notes }}</p></div> }
      <p class="brief__ad">Label the post as paid: use #ad or the platform's paid-partnership label.</p>
    </div>
  `,
  styles: [`
    .brief { display: grid; gap: 10px; font-size: var(--fs-secondary); }
    .brief p { margin: 0; white-space: pre-line; line-height: 1.5; color: var(--text2); }
    .brief__desc { color: var(--text) !important; }
    .brief__row { display: grid; grid-template-columns: 110px 1fr; gap: 8px; align-items: baseline; }
    @media (max-width: 520px) { .brief__row { grid-template-columns: 1fr; gap: 4px; } }
    .brief__label { color: var(--muted); font-size: var(--fs-caption); font-weight: 600; text-transform: uppercase; letter-spacing: .03em; }
    .brief__label--ok { color: var(--success); }
    .brief__label--no { color: var(--danger); }
    .brief__chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .brief__chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid var(--border); border-radius: 99px; background: var(--surface); color: var(--text);
      font: inherit; font-size: var(--fs-secondary); cursor: pointer; text-decoration: none; i { color: var(--muted); } &:hover { border-color: var(--border-strong); } }
    .brief__ad { font-size: var(--fs-caption) !important; color: var(--muted) !important; }
    .brief__hint { margin-top: 6px !important; font-size: var(--fs-caption); }
    .brief__copy { margin-top: 6px; }
  `],
})
export class CampaignBriefView {
  private readonly toast = inject(ToastService);
  readonly brief = input.required<CampaignBrief>();

  handleList() {
    return Object.entries(this.brief().handles ?? {}).map(([platform, handle]) => ({ platform, handle, label: platformName(platform) }));
  }
  shortLink(url: string) { return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); }

  copy(text: string) {
    navigator.clipboard?.writeText(text).then(
      () => this.toast.show(`Copied ${text}`, 'success', 2000),
      () => this.toast.show('Could not copy. Select the text and copy it instead.', 'error'),
    );
  }
}

/** Whether a brief has anything to show beyond the always-present #ad reminder. */
export const hasBrief = (b: CampaignBrief | null | undefined): b is CampaignBrief =>
  !!b && !!(b.description || b.dos || b.donts || b.notes || b.caption || b.requirements || b.sound || b.link || b.promo_code || b.hashtags?.length || Object.keys(b.handles ?? {}).length);
