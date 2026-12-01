import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../components/toast/toast.service';
import { NichesService } from '../../../core/services/creator/niches.service';
import { MAX_NICHES, MAX_NICHE_LENGTH, NICHE_SUGGESTIONS } from '../../../core/utils/niches';
import { COUNTRY_SUGGESTIONS, MAX_AUDIENCE_COUNTRIES } from '../../../core/utils/countries';
import { errText } from '../package-campaign/package-format';

/**
 * Where a creator says what they make content about and where they and their audience are.
 * Brands target campaigns by niche and country, so a creator without them is never matched
 * to a campaign that targets them.
 */
@Component({
  selector: 'app-niches',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './niches.html',
  styleUrl: '../package-campaign/package.shared.scss',
})
export class Niches implements OnInit {
  private readonly api = inject(NichesService);
  private readonly toast = inject(ToastService);

  /** Inside the Profile tabs the page title and back link are not needed. */
  @Input() embedded = false;

  readonly maxNiches = MAX_NICHES;
  readonly maxLength = MAX_NICHE_LENGTH;

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly selected = signal<string[]>([]);
  /** What is saved on the server, to tell whether there is anything to save. */
  private readonly saved = signal<string[]>([]);
  /** When added niches start to count for matching; null when nothing is waiting. */
  readonly nichesPendingFrom = signal<string | null>(null);
  readonly audiencePendingFrom = signal<string | null>(null);
  draft = '';

  readonly suggestions = computed(() => NICHE_SUGGESTIONS.filter((n) => !this.has(n)));
  readonly dirty = computed(() => this.key(this.selected()) !== this.key(this.saved()));

  /* Location: where the creator is based, and where their audience is. */
  readonly countries = COUNTRY_SUGGESTIONS;
  readonly maxAudience = MAX_AUDIENCE_COUNTRIES;
  readonly base = signal<string | null>(null);
  readonly audience = signal<string[]>([]);
  private readonly savedLocation = signal('');
  readonly savingLocation = signal(false);
  baseDraft = '';
  audienceDraft = '';
  readonly audienceSuggestions = computed(() => this.countries.filter((c) => !this.audience().some((a) => a.toLowerCase() === c.toLowerCase())));
  readonly locationDirty = computed(() => this.locationKey() !== this.savedLocation());
  private locationKey() { return `${(this.base() ?? '').toLowerCase()}#${this.key(this.audience())}`; }

  async ngOnInit() {
    try {
      const [n, loc] = await Promise.all([this.api.load(), this.api.loadLocation()]);
      this.selected.set(n.niches);
      this.saved.set(n.niches);
      this.nichesPendingFrom.set(n.pendingFrom);
      this.base.set(loc.location);
      this.audience.set(loc.audienceLocations);
      this.audiencePendingFrom.set(loc.audiencePendingFrom ?? null);
      this.savedLocation.set(this.locationKey());
    } catch (e: any) {
      this.error.set(errText(e, 'Could not load your niches.'));
    } finally {
      this.loading.set(false);
    }
  }

  private key = (list: string[]) => list.map((n) => n.toLowerCase()).sort().join('|');
  private has(n: string) { return this.selected().some((x) => x.toLowerCase() === n.trim().toLowerCase()); }

  add(value: string) {
    const n = value.replace(/\s+/g, ' ').trim();
    if (!n) return;
    if (/[,<>]/.test(n)) { this.toast.show('A niche cannot contain commas or angle brackets.', 'error'); return; }
    if (n.length > this.maxLength) { this.toast.show(`A niche can be at most ${this.maxLength} characters.`, 'error'); return; }
    if (this.has(n)) { this.draft = ''; return; }
    if (this.selected().length >= this.maxNiches) { this.toast.show(`Choose at most ${this.maxNiches} niches.`, 'error'); return; }
    this.selected.update((l) => [...l, n]);
    this.draft = '';
  }

  onKey(e: KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); this.add(this.draft); }
  }

  remove(i: number) { this.selected.update((l) => l.filter((_, x) => x !== i)); }

  private cleanPlace(v: string) { return v.replace(/\s+/g, ' ').trim().slice(0, 60); }

  setBase(value: string) {
    const c = this.cleanPlace(value);
    if (/[<>]/.test(c)) { this.toast.show('A place name cannot contain angle brackets.', 'error'); return; }
    this.base.set(c || null);
    this.baseDraft = '';
  }

  addAudience(value: string) {
    const c = this.cleanPlace(value);
    if (!c) return;
    if (/[<>]/.test(c)) { this.toast.show('A place name cannot contain angle brackets.', 'error'); return; }
    if (this.audience().some((a) => a.toLowerCase() === c.toLowerCase())) { this.audienceDraft = ''; return; }
    if (this.audience().length >= this.maxAudience) { this.toast.show(`Choose at most ${this.maxAudience} countries.`, 'error'); return; }
    this.audience.update((l) => [...l, c]);
    this.audienceDraft = '';
  }

  removeAudience(i: number) { this.audience.update((l) => l.filter((_, x) => x !== i)); }

  onAudienceKey(e: KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); this.addAudience(this.audienceDraft); }
  }

  async saveLocation() {
    if (this.baseDraft.trim()) this.setBase(this.baseDraft);
    this.addAudience(this.audienceDraft);
    this.savingLocation.set(true);
    try {
      const saved = await this.api.saveLocation({ location: this.base(), audienceLocations: this.audience() });
      this.base.set(saved.location);
      this.audience.set(saved.audienceLocations);
      this.audiencePendingFrom.set(saved.audiencePendingFrom ?? null);
      this.savedLocation.set(this.locationKey());
      this.toast.show(saved.audiencePendingFrom
        ? `Saved. The countries you added count for matching from ${this.day(saved.audiencePendingFrom)}.`
        : 'Saved. Campaigns that target your audience\'s countries will show up under Find campaigns.', 'success');
    } catch (e: any) {
      this.toast.show(errText(e, 'Could not save your location.'), 'error', 5000);
    } finally {
      this.savingLocation.set(false);
    }
  }

  async save() {
    this.add(this.draft);
    this.saving.set(true);
    try {
      const r = await this.api.save(this.selected());
      this.selected.set(r.niches);
      this.saved.set(r.niches);
      this.nichesPendingFrom.set(r.pendingFrom);
      this.toast.show(r.pendingFrom ? `Saved. The niches you added count for matching from ${this.day(r.pendingFrom)}.`
        : r.niches.length ? 'Niches saved. Campaigns that fit you will show up under Find campaigns.' : 'Niches cleared.', 'success');
    } catch (e: any) {
      this.toast.show(errText(e, 'Could not save your niches.'), 'error', 5000);
    } finally {
      this.saving.set(false);
    }
  }

  /** "5 Dec". */
  day(iso: string) { return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }); }
}
