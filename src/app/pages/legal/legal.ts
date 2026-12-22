import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { PlatformSettingsService } from '../../core/services/settings/platform-settings.service';

export type LegalDoc = 'terms' | 'privacy' | 'acceptable-use';

const NAMES: Record<LegalDoc, string> = { terms: 'Terms of Service', privacy: 'Privacy Policy', 'acceptable-use': 'Acceptable Use Policy' };

/** Public Terms of Service and Privacy Policy pages (linked from TikTok, Meta and app stores). */
@Component({
  selector: 'app-legal',
  imports: [RouterLink],
  templateUrl: './legal.html',
  styleUrl: './legal.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Legal {
  readonly doc: LegalDoc = ((d) => (d in NAMES ? d : 'terms'))(inject(ActivatedRoute).snapshot.data['doc']) as LegalDoc;
  readonly updated = this.doc === 'privacy' ? '22 December 2026' : '6 December 2026';
  /** The current service fee, from the admin setting, so the terms never quote an old rate. */
  readonly feePct = inject(PlatformSettingsService).platformFeePct;
  readonly email = 'info@trendors.app';

  constructor() {
    const name = NAMES[this.doc];
    inject(Title).setTitle(`${name} · Trendors`);
    inject(Meta).updateTag({ name: 'description', content: `The Trendors ${name}.` });
    // Links such as /terms#cancellation land on that section (the app does not turn on router anchor scrolling).
    const fragment = inject(ActivatedRoute).snapshot.fragment;
    afterNextRender(() => { if (fragment) document.getElementById(fragment)?.scrollIntoView(); });
  }
}
