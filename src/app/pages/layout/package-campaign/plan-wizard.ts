import { CampaignMaterialsView } from './campaign-materials/campaign-materials';
import { CampaignBriefView, hasBrief } from './campaign-brief/campaign-brief';
import { CommonModule, Location } from '@angular/common';
import { MAX_CAMPAIGN_NICHES, NICHE_SUGGESTIONS } from '../../../core/utils/niches';
import { afterRenderEffect, Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../components/toast/toast.service';
import {
  BONUS_METRICS, CAMPAIGN_PLATFORMS, CONTENT_TYPES, DELIVERABLE_PLATFORMS, MILESTONE_METRICS, PACKAGE_PLATFORMS,
  CampaignType, Deliverable, Milestone, PackageInfo, PlanForm, PlanSummary,
} from '../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { PlatformSettingsService } from '../../../core/services/settings/platform-settings.service';
import { errText, label, naira, tone, anyOfText } from './package-format';
import { clampCreators, earnings, hoursText, isResults, minimumText, places, ratesOf, ratesText } from '../../../core/utils/results-pay';

const STEPS = ['Package', 'About the campaign', 'Platforms & creators', 'Review & pay'] as const;

export { NICHE_SUGGESTIONS };
import { COUNTRY_SUGGESTIONS } from '../../../core/utils/countries';
export { COUNTRY_SUGGESTIONS };
/** The questions at the top of the brief, worded for what the campaign is for: a song is not a "product". */
export interface BriefCopy {
  namePlaceholder: string; productLabel: string; productPlaceholder: string;
  aboutLabel: string; aboutHint: string; aboutPlaceholder: string; linkLabel: string; linkPlaceholder: string;
}
const COPY: Record<'song' | 'launch' | 'sales' | 'seen', BriefCopy> = {
  song: {
    namePlaceholder: "e.g. 'Sunday Love' TikTok push",
    productLabel: 'Song and artist', productPlaceholder: "e.g. 'Sunday Love' by Tobi Ade",
    aboutLabel: 'About the song',
    aboutHint: 'What the song is about, its vibe, and what creators should make with it: a dance, a lip-sync, a skit or a story. Creators read this first.',
    aboutPlaceholder: "e.g. 'Sunday Love' is a mid-tempo Afrobeats love song. Use the hook in a video about your Sunday plans with someone special, a couple's dance, or a funny skit about being stood up. Keep it fun and natural.",
    linkLabel: 'Where to listen', linkPlaceholder: 'e.g. audiomack.com/tobiade/song/sunday-love',
  },
  launch: {
    namePlaceholder: 'e.g. Kicks Runner 2 launch',
    productLabel: "What you're launching", productPlaceholder: 'e.g. Kicks Runner 2 sneakers',
    aboutLabel: 'About the launch',
    aboutHint: "What's new, who it's for, when it's out, and how the post should feel. Creators read this first.",
    aboutPlaceholder: "e.g. We're launching the Kicks Runner 2, a light everyday sneaker for young professionals in Lagos, out on 10 January. Show it in real life: on the way to work, out with friends. Keep it natural, not an advert.",
    linkLabel: 'Link', linkPlaceholder: 'yourbrand.com/new',
  },
  sales: {
    namePlaceholder: 'e.g. Glow Body Butter December sale',
    productLabel: 'What you sell', productPlaceholder: 'e.g. Glow Body Butter, ₦6,500',
    aboutLabel: 'About the offer',
    aboutHint: "What you sell, who it's for, why buy now (a discount, a limited run), and how the post should feel. Creators read this first.",
    aboutPlaceholder: 'e.g. Our shea body butter keeps skin soft all day. 15% off this month with code GLOW15. Show it in your routine and say how it feels.',
    linkLabel: 'Where to buy or sign up', linkPlaceholder: 'yourbrand.com/shop',
  },
  seen: {
    namePlaceholder: 'e.g. Kicks Co December push',
    productLabel: 'Brand, product or service', productPlaceholder: 'e.g. Kicks Co sneakers',
    aboutLabel: 'About the campaign',
    aboutHint: "What you're promoting, who it's for, and how the post should feel. Creators read this first.",
    aboutPlaceholder: "e.g. Kicks Co makes light everyday sneakers for young professionals in Lagos. Show them in real life: on the way to work, out with friends. Keep it natural, not an advert.",
    linkLabel: 'Link', linkPlaceholder: 'yourbrand.com/product',
  },
};

/** The niches shown first for each goal (all of them are one tap away). */
const NICHES_FOR: Record<'song' | 'launch' | 'sales' | 'seen', string[]> = {
  song: ['Music', 'Comedy & skits', 'Entertainment & Nollywood', 'Lifestyle', 'Relationships', 'Fashion', 'Sports & football', 'Faith'],
  launch: ['Lifestyle', 'Fashion', 'Beauty & skincare', 'Tech & gadgets', 'Food', 'Comedy & skits', 'Business', 'Fitness'],
  sales: ['Lifestyle', 'Fashion', 'Beauty & skincare', 'Food', 'Tech & gadgets', 'Health', 'Parenting & family', 'Finance & money'],
  seen: ['Lifestyle', 'Fashion', 'Beauty & skincare', 'Food', 'Comedy & skits', 'Tech & gadgets', 'Music', 'Entertainment & Nollywood'],
};

/** Why brands come to Trendors, in their words. Some also set up the form (see addObjective). */
export const OBJECTIVE_CHOICES = ['Get seen by more people', 'Launch something new', 'Push a song', 'Get sales or sign-ups'];
const DEFAULT_USAGE_RIGHTS = 'The brand may repost the content on its own channels for 90 days.';

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };

const blank = (): PlanForm => ({
  name: '', product: '', description: '', objectives: '', usage_rights: DEFAULT_USAGE_RIGHTS,
  // #ad from the start: paid posts must be labelled.
  hash_tags: ['#ad'], link: '', brief_details: { handles: {}, dos: '', donts: '', promo_code: '', notes: '', sound_url: '', sound_part: '', sound_example_url: '', sound_rights: false, caption: '', requirements: '', vibe: '', materials_after_accept: false },
  platforms: [], niches: [], audience_countries: [],
  follower_min: null, follower_max: null, package_key: '', campaign_type: '', creators_count: null, draft_review: false, unclaimed_bonus: 'return', platform_priority: [],
  base_fee_budget: 0, reward_pool_budget: 0, bonus_pool_budget: 0,
  start_date: inDays(3), end_date: inDays(31),
  deliverables: [{ content_type: 'post', platform: 'instagram', quantity: 1, rate_per_post: 0 }],
  reward_milestones: [], bonus_rule: null,
});

/** Why a campaign goes to a person before it can be paid for, in words a brand can use. */
const REVIEW_REASONS: Record<string, string> = {
  managed_package: 'its package is managed by Trendors',
  budget_outside_package_range: "its budget is outside the package's usual range",
  high_budget: 'its budget is high',
  restricted_keyword: 'its brief mentions something we check by hand',
};

type ChipList = 'niches' | 'audience_countries' | 'hash_tags';

const day = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10) : '');

/**
 * A brand building a package campaign: pick a package, describe the work, set
 * who can take part, price it, and review exactly what will be charged. The
 * server validates and prices everything; this screen only collects it.
 */
@Component({
  selector: 'app-plan-wizard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CampaignBriefView, CampaignMaterialsView],
  templateUrl: './plan-wizard.html',
  styleUrl: './package.shared.scss',
})
export class PlanWizard implements OnInit {
  private readonly api = inject(PackageCampaignService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly toast = inject(ToastService);
  private readonly platform = inject(PlatformSettingsService);

  readonly steps = STEPS;
  readonly today = isoDay(new Date());
  /** Why the number of creators is not the one typed, when it had to be changed to fit the package. */
  readonly creatorsNote = signal('');
  readonly campaignPlatforms = CAMPAIGN_PLATFORMS;
  readonly deliverablePlatforms = DELIVERABLE_PLATFORMS;
  readonly packagePlatforms = PACKAGE_PLATFORMS;
  readonly anyOfText = anyOfText;
  /** Platforms creators can connect. Others are shown but cannot be added: nobody could be matched on them. */
  readonly connectable = signal<string[]>(['twitter']);
  /** A platform already on a saved draft can still be removed; only adding is blocked. */
  unavailableChosen() { return this.form.platforms.filter((p) => !this.connectable().includes(p)); }
  platformLocked(p: string) { return !this.connectable().includes(p) && !this.form.platforms.includes(p); }
  readonly contentTypes = CONTENT_TYPES;
  readonly milestoneMetrics = MILESTONE_METRICS;
  readonly bonusMetrics = BONUS_METRICS;
  readonly label = label;
  readonly tone = tone;
  readonly naira = naira;
  readonly hasBrief = hasBrief;
  readonly autoAssign = this.platform.autoAssign;

  readonly step = signal(0);
  readonly packages = signal<PackageInfo[]>([]);
  readonly busy = signal<'save' | 'submit' | 'pay' | null>(null);
  readonly loading = signal(true);
  readonly campaignId = signal<number | null>(null);
  readonly summary = signal<PlanSummary | null>(null);
  readonly payStep = signal('');
  readonly problems = signal<string[]>([]);
  private readonly problemList = viewChild<ElementRef<HTMLElement>>('problemList');
  /** The list is above the form and the buttons are below it: bring it into view, or nothing seems to happen. */
  private readonly showProblems = afterRenderEffect(() => {
    if (this.problems().length) this.problemList()?.nativeElement.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  });

  form: PlanForm = blank();
  readonly nicheSuggestions = NICHE_SUGGESTIONS;
  showAllNiches = false;
  /**
   * A short list first: the niches that suit the campaign's goal, plus any already picked, in the list's order.
   * "Show all" opens the rest. Twenty chips at once was a wall to read through.
   */
  shownNiches(): readonly string[] {
    if (this.showAllNiches) return NICHE_SUGGESTIONS;
    const suits = new Set(NICHES_FOR[this.briefKind()]);
    return NICHE_SUGGESTIONS.filter((n) => suits.has(n) || this.form.niches.includes(n));
  }
  hiddenNiches() { return NICHE_SUGGESTIONS.length - this.shownNiches().length; }
  readonly maxCampaignNiches = MAX_CAMPAIGN_NICHES;
  /** Niches come from the fixed list only: pick or unpick, up to MAX_CAMPAIGN_NICHES. */
  toggleNiche(n: string) {
    const i = this.form.niches.indexOf(n);
    if (i >= 0) this.form.niches.splice(i, 1);
    else if (this.form.niches.length < MAX_CAMPAIGN_NICHES) this.form.niches.push(n);
  }
  readonly objectiveChoices = OBJECTIVE_CHOICES;
  /** Text typed into a chip box but not yet added; added when the brand moves on so nothing typed is lost. */
  draft = { niches: '', audience_countries: '', hash_tags: '' };
  showUsage = false;
  /**
   * An older campaign that has a sound but not the "Push a song" goal: its sound stays on screen so it is not
   * dropped unseen, with a button to remove it. New campaigns only get the sound with the song goal.
   */
  showSound = false;
  /** Folded-away parts of the brief: opened by the brand, or already when they hold something. */
  showMore = false;
  bonusOn = false;

  // Plain methods, not computed(): `form` is a plain object, so a computed would never notice the package changing.
  /** The song box shows only for a song push (or an older campaign that already has a sound). */
  soundShown() { return this.form.campaign_type === 'sound' || (this.form.campaign_type !== 'product' && (this.hasObjective('Push a song') || this.showSound)); }

  /* ----------------------------------------------------------- campaign type */

  readonly campaignTypes: { key: CampaignType; title: string; text: string; icon: string }[] = [
    { key: 'product', title: 'Promote a product or brand', text: 'Creators show your product. Each sends you a draft to approve before posting.', icon: 'ti-shopping-bag' },
    { key: 'sound', title: 'Push a TikTok sound', text: 'Creators use your song or sound in their TikToks and post straight away, while it trends.', icon: 'ti-music' },
  ];
  /** The type decides the platform (a sound is TikTok only), draft review, and which parts of the brief show. */
  pickType(t: CampaignType) {
    this.form.campaign_type = t;
    const { chips, rest } = this.goalParts();
    if (t === 'sound') {
      if (!chips.includes('Push a song')) this.setGoals(['Push a song', ...chips], rest);
      this.form.platforms = ['tiktok'];
    } else {
      if (chips.includes('Push a song')) this.setGoals(chips.filter((c) => c !== 'Push a song'), rest);
      this.form.platforms = this.form.platforms.filter((p) => this.connectable().includes(p));
    }
  }
  /** Goals the brand may still pick: a sound campaign's goal is the sound; a product campaign does not push one. */
  goalChoices() {
    if (this.form.campaign_type === 'sound') return [] as string[];
    return this.objectiveChoices.filter((o) => this.form.campaign_type !== 'product' || o !== 'Push a song');
  }
  /** Fixed-price packages: the number of creators is the package's, not the brand's. */
  fixedPlaces(p: PackageInfo | null = this.chosenPackage()) { const r = this.places(p); return !!p && isResults(p) && !p.shared_pool && r.min === r.max; }
  /** "7 days": how long each post earns on a pool campaign. */
  earnText(p: PackageInfo | null = this.chosenPackage()) { return hoursText(p?.payout_hours ?? 168); }
  removeSound() {
    Object.assign(this.form.brief_details, { sound_url: '', sound_part: '', sound_example_url: '', sound_rights: false });
    this.showSound = false;
  }
  chosenPackage() { return this.packages().find((p) => p.key === this.form.package_key) ?? null; }
  /** The package sets creator fees and the milestone, so the brand only picks platforms and a creator count. */
  priced() { return Number(this.chosenPackage()?.base_fee) > 0 || this.pool(); }
  /** Open Viral: one shared pool, no places, no minimum. */
  pool(p: PackageInfo | null = this.chosenPackage()) { return !!p?.shared_pool; }
  /** Who decides draft review for a package: the brand ('choose'), or the package ('always' / 'never'). */
  reviewMode(p: PackageInfo | null = this.chosenPackage()): 'choose' | 'always' | 'never' {
    return p?.draft_review_mode ?? (p?.draft_review === false ? 'never' : 'choose');
  }
  /** Whether creators will send drafts for approval, as chosen so far. */
  reviewOn() {
    if (this.form.campaign_type === 'product') return true;
    if (this.form.campaign_type === 'sound') return false;
    const m = this.reviewMode();
    return m === 'always' || (m === 'choose' && this.form.draft_review);
  }

  async ngOnInit() {
    try {
      this.packages.set(await this.api.packages());
      this.connectable.set(await this.api.connectablePlatforms());
      const id = Number(this.route.snapshot.paramMap.get('id'));
      if (id) await this.load(id);
    } catch (e) {
      this.toast.show(errText(e, 'Could not load the packages.'), 'error');
    } finally {
      this.loading.set(false);
    }
  }

  private async load(id: number) {
    const s = await this.api.review(id);
    if (s.lifecycle !== 'draft') {
      this.router.navigate(['/home/plan', id], { replaceUrl: true });
      return;
    }
    this.campaignId.set(id);
    this.summary.set(s);
    this.form = {
      name: s.name, product: s.product ?? '', description: s.brief ?? '', objectives: s.objectives ?? '', usage_rights: s.usageRights ?? '',
      hash_tags: [...(s.briefDetails?.hashtags ?? [])], link: s.briefDetails?.link ?? '',
      brief_details: {
        handles: { ...(s.briefDetails?.handles ?? {}) }, dos: s.briefDetails?.dos ?? '', donts: s.briefDetails?.donts ?? '',
        promo_code: s.briefDetails?.promo_code ?? '', notes: s.briefDetails?.notes ?? '',
        sound_url: s.briefDetails?.sound?.url ?? '', sound_part: s.briefDetails?.sound?.part ?? '',
        sound_example_url: s.briefDetails?.sound?.example ?? '', sound_rights: !!s.soundRights,
        caption: s.briefDetails?.caption ?? '', requirements: s.briefDetails?.requirements ?? '', vibe: s.briefDetails?.sound?.vibe ?? '',
        materials_after_accept: !!s.materialsAfterAccept,
      },
      platforms: [...s.platformPriority.filter((p) => s.filters.platforms.includes(p)), ...s.filters.platforms.filter((p) => !s.platformPriority.includes(p))], niches: s.filters.niches.filter((n) => NICHE_SUGGESTIONS.includes(n)), audience_countries: [...s.filters.audienceCountries],
      follower_min: s.filters.followerMin, follower_max: s.filters.followerMax, package_key: s.package?.key ?? '', campaign_type: s.campaignType ?? '',
      creators_count: s.creators, draft_review: !!s.draftReview?.on, unclaimed_bonus: s.unclaimedBonus ?? 'return', platform_priority: [...s.platformPriority],
      base_fee_budget: s.compensation.baseFee, reward_pool_budget: s.compensation.rewardPool, bonus_pool_budget: s.compensation.campaignBonusPool,
      start_date: day(s.deadlines.start), end_date: day(s.deadlines.end),
      deliverables: s.deliverables.length ? s.deliverables.map((d) => ({ ...d })) : blank().deliverables,
      reward_milestones: s.rewards.milestones.map((m) => ({ ...m })), bonus_rule: s.rewards.campaignBonusRule ? { ...s.rewards.campaignBonusRule } : null,
    };
    this.showUsage = !!this.form.usage_rights && this.form.usage_rights !== DEFAULT_USAGE_RIGHTS;
    const bd = this.form.brief_details;
    this.showSound = !!bd.sound_url && !this.hasObjective('Push a song');
    this.showMore = !!(bd.dos || bd.donts || bd.notes);
    this.bonusOn = !!this.form.bonus_rule;
  }

  /* ------------------------------------------------------------- navigation */

  go(i: number) {
    this.step.set(Math.max(0, Math.min(STEPS.length - 1, i)));
    this.problems.set([]);
  }

  /** What is missing or wrong on a step, by the rules the server applies at submit, so nobody finds out only at the end. */
  stepProblems(step: number): string[] {
    const f = this.form;
    const out: string[] = [];
    if (step === 0 && !f.campaign_type) out.push('Say what the campaign is for: a product or a TikTok sound.');
    if (step === 0 && !f.package_key) out.push('Choose a package to continue.');
    if (step === 1) {
      if (!f.name.trim()) out.push('Give the campaign a name.');
      if (!f.product.trim()) out.push(`Fill in "${this.copy().productLabel}".`);
      if (f.campaign_type === 'sound' && !f.brief_details.sound_url.trim()) out.push('Add the link to the TikTok sound creators should use.');
      if (this.soundShown() && f.brief_details.sound_url.trim() && !f.brief_details.sound_rights) out.push('Confirm you own the song or sound, or have permission to promote it.');
      if (!f.start_date || !f.end_date) out.push('Set the campaign start and end dates.');
      else if (f.end_date <= f.start_date) out.push('The end date must be after the start date.');
      else if (f.end_date <= isoDay(new Date())) out.push('Choose an end date after today.');
      if (!f.niches.length) out.push('Choose at least one creator niche.');
    }
    if (step === 2 && this.priced()) {
      if (!f.platforms.length) out.push('Choose at least one platform.');
      if (f.campaign_type === 'sound' && f.platforms.some((p) => p !== 'tiktok')) out.push('A TikTok sound campaign runs on TikTok only.');
      if (this.pool() && f.platforms.includes('twitter')) out.push('Open Viral runs on TikTok, Instagram and Facebook. Remove X.');
      const locked = this.unavailableChosen();
      if (locked.length) out.push(`Creators cannot connect ${locked.map((p) => this.platformName(p)).join(', ')} yet. Remove it to continue.`);
    }
    return out;
  }

  /** Stops on the first step between here and `target` that still needs something, and says what. */
  private blockedBefore(target: number): boolean {
    this.flushDrafts();
    for (let i = this.step(); i < target; i++) {
      const problems = this.stepProblems(i);
      if (!problems.length) continue;
      this.step.set(i);
      this.problems.set(problems);
      return true;
    }
    return false;
  }

  async next() {
    if (this.blockedBefore(this.step() + 1)) return;
    if (!(await this.save())) return;
    this.go(this.step() + 1);
    if (this.step() === STEPS.length - 1) await this.refreshReview();
  }

  async openStep(i: number) {
    if (i === this.step()) return;
    if (i > this.step() && this.blockedBefore(i)) return;
    if (i > this.step() && !(await this.save())) return;
    this.go(i);
    if (i === STEPS.length - 1) await this.refreshReview();
  }

  /* ----------------------------------------------------------------- saving */

  private payload(): Partial<PlanForm> {
    const f = this.form;
    const priced = this.priced();
    const manual: Partial<PlanForm> = priced
      ? {}
      : {
          base_fee_budget: Number(f.base_fee_budget) || 0,
          reward_pool_budget: this.milestoneTotal() > 0 || Number(f.reward_pool_budget) > 0 ? Number(f.reward_pool_budget) || 0 : 0,
          bonus_pool_budget: this.bonusOn ? Number(f.bonus_pool_budget) || 0 : 0,
          bonus_rule: this.bonusOn ? f.bonus_rule : null,
          deliverables: f.deliverables.map((d) => ({ ...d, quantity: Number(d.quantity) || 0, rate_per_post: Number(d.rate_per_post) || 0 })),
          reward_milestones: f.reward_milestones.map((m, i) => ({ ...m, id: m.id || `m${i + 1}`, threshold: Number(m.threshold) || 0, amount: Number(m.amount) || 0 })),
        };
    // With a priced package the server works out deliverables, budgets and the reward from the platforms and creator count.
    // Follower range and audience location are not the brand's to set: the package decides who can take part.
    const { follower_min: _fmin, follower_max: _fmax, audience_countries: _ac, draft_review: _dr, ...all } = f;
    const { deliverables: _d, reward_milestones: _m, bonus_rule: _b, base_fee_budget: _bf, reward_pool_budget: _rp, bonus_pool_budget: _bp, ...rest } = all;
    return {
      ...(priced ? rest : all),
      creators_count: f.creators_count === null || (f.creators_count as any) === '' ? null : Number(f.creators_count),
      platform_priority: [...f.platforms],
      // The brand's choice counts only where the package lets them choose.
      ...(this.reviewMode() === 'choose' && !f.campaign_type ? { draft_review: !!f.draft_review } : {}),
      campaign_type: f.campaign_type || null as any,
      // Only the handles for platforms still chosen, and only filled ones.
      // No song goal, no sound: what was typed stays in the form in case the goal is picked again, but is not saved.
      brief_details: { ...f.brief_details, ...(this.soundShown() ? {} : { sound_url: '', sound_part: '', sound_example_url: '', sound_rights: false, vibe: '' }), ...(f.campaign_type === 'sound' ? { caption: '', requirements: '' } : {}), handles: Object.fromEntries(f.platforms.map((p) => [p, (f.brief_details.handles[p] ?? '').trim()]).filter(([, h]) => h)) },
      start_date: f.start_date || (null as any),
      end_date: f.end_date || (null as any),
      ...manual,
    };
  }

  async save(): Promise<boolean> {
    this.flushDrafts();
    this.busy.set('save');
    this.problems.set([]);
    try {
      const body = this.payload();
      const id = this.campaignId();
      const s = id ? await this.api.updateDraft(id, body) : await this.api.createDraft(body);
      this.summary.set(s);
      if (!id) {
        this.campaignId.set(s.campaignId);
        // Only update the address bar. Navigating from /plan/new to /plan/:id/edit would rebuild
        // this page and send the creator back to step 1 after their first Save & continue.
        this.location.replaceState(`/home/plan/${s.campaignId}/edit`);
      }
      return true;
    } catch (e: any) {
      this.problems.set([errText(e, 'Could not save the draft.')]);
      return false;
    } finally {
      this.busy.set(null);
    }
  }

  private async refreshReview() {
    const id = this.campaignId();
    if (id) this.summary.set(await this.api.review(id));
  }

  async saveAndExit() {
    if (await this.save()) {
      this.toast.show('Draft saved.', 'success');
      this.router.navigate(['/home/plan', this.campaignId()]);
    }
  }

  /* ------------------------------------------------------------- chip inputs */

  private chipKey = (list: ChipList) => list;
  addChip(list: ChipList, value: string) {
    let v = value.trim();
    if (list === 'hash_tags' && v) v = '#' + v.replace(/^#+/, '').replace(/\s+/g, '');
    if (v === '#') v = '';
    const l = this.form[this.chipKey(list)];
    if (v && !l.some((x) => x.toLowerCase() === v.toLowerCase())) l.push(v);
    this.draft[list] = '';
  }
  removeChip(list: ChipList, i: number) { this.form[list].splice(i, 1); }
  onChipKey(e: KeyboardEvent, list: ChipList) {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); this.addChip(list, this.draft[list]); }
    else if (e.key === 'Backspace' && !this.draft[list] && this.form[list].length) this.form[list].pop();
  }
  private flushDrafts() { (['niches', 'audience_countries', 'hash_tags'] as const).forEach((k) => this.draft[k].trim() && this.addChip(k, this.draft[k])); }
  /** The most specific goal picked decides how the questions are worded: a song, then a launch, then sales. */
  briefKind(): keyof typeof COPY {
    if (this.hasObjective('Push a song')) return 'song';
    if (this.hasObjective('Launch something new')) return 'launch';
    if (this.hasObjective('Get sales or sign-ups')) return 'sales';
    return 'seen';
  }
  copy(): BriefCopy { return COPY[this.briefKind()]; }

  /**
   * The goal is stored as one line of text: the chips picked first, then anything else (older campaigns typed it).
   */
  private goalParts(): { chips: string[]; rest: string } {
    let rest = this.form.objectives;
    const chips: string[] = [];
    for (;;) {
      const hit = OBJECTIVE_CHOICES.find((o) => rest.toLowerCase().startsWith(o.toLowerCase()) && /^(\.|$)/.test(rest.slice(o.length)));
      if (!hit) break;
      chips.push(hit);
      rest = rest.slice(hit.length).replace(/^\. ?/, '');
    }
    return { chips, rest };
  }
  private setGoals(chips: string[], rest: string) { this.form.objectives = [...chips, rest].filter((x) => x !== '').join('. '); }

  hasObjective(text: string) { return this.form.objectives.toLowerCase().includes(text.toLowerCase()); }

  /** A chip turns its goal on, or off again. Whatever else the brand typed stays. */
  toggleObjective(text: string) {
    if (!this.hasObjective(text)) return this.addObjective(text);
    const { chips, rest } = this.goalParts();
    if (chips.includes(text)) this.setGoals(chips.filter((c) => c !== text), rest);
    // Typed inside a sentence rather than picked: take the words out of what was typed.
    else this.setGoals(chips, rest.replace(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').replace(/\s{2,}/g, ' ').trim());
    // The sections it opened stay open with whatever was typed.
  }

  addObjective(text: string) {
    if (this.hasObjective(text)) return;
    const { chips, rest } = this.goalParts();
    this.setGoals([...chips, text], rest);
    // Some goals need a part of the brief: open it.
    if (text === 'Launch something new') {
      // Launches work as a short burst. Only change dates the brand has not set themselves.
      const untouched = !this.form.end_date || (this.form.start_date === inDays(3) && this.form.end_date === inDays(31));
      if (untouched) this.setDuration(2);
    }
  }
  setDuration(weeks: number) {
    const start = this.form.start_date ? new Date(this.form.start_date) : new Date();
    start.setDate(start.getDate() + weeks * 7);
    this.form.end_date = isoDay(start);
  }

  /** The price so far, shown from the first step so nothing about cost is a surprise at the end. */
  priceLine(): string {
    if (!this.priced()) return '';
    const f = this.fee();
    if (this.pool()) return `${naira(this.escrowMax())} pool · ${this.ratesText(this.chosenPackage()!)}, up to ${naira(this.fee().max)} a post · anything not earned comes back`;
    if (this.results()) return `${this.creators()} creator${this.creators() === 1 ? '' : 's'} · up to ${naira(this.escrowMax())} held · creators are paid for their results and anything not earned comes back`;
    if (this.creators() > 0 && f.posts > 0) {
      return f.extra > 0
        ? `Up to ${naira(this.escrowMax())} held · ${naira(this.baseBudget())} base fees, the rest only if creators reach the milestone`
        : `${naira(this.baseBudget())} in base fees`;
    }
    return `Base fee ${naira(f.base)} per post${f.extra > 0 ? `, up to ${naira(f.max)} with the bonus` : ''}. Choose platforms and creators to see the total.`;
  }

  /* ---------------------------------------------------------------- package */

  pickPackage(p: PackageInfo) {
    this.creatorsNote.set('');
    this.form.package_key = p.key;
    // Base fee packages decide how many creators the campaign pays for; pay-for-results packages let the brand choose.
    // Open Viral reads views for free only on TikTok, Instagram and Facebook.
    if (p.shared_pool) { this.form.creators_count = null; this.form.platforms = this.form.platforms.filter((x) => x !== 'twitter'); return; }
    if (isResults(p)) this.form.creators_count = clampCreators(p, this.form.creators_count);
    else if (Number(p.base_fee) > 0) this.form.creators_count = this.creatorsFor(p);
  }

  /* --------------------------------------------------------- pay for results */

  results(p: PackageInfo | null = this.chosenPackage()) { return isResults(p); }
  places(p: PackageInfo | null = this.chosenPackage()) { return p ? places(p) : { min: 1, max: 1 }; }
  /** The brand changes how many creators; kept inside the package's range. */
  setCreators(v: unknown) {
    const p = this.chosenPackage();
    if (!p || !isResults(p)) return;
    this.form.creators_count = clampCreators(p, v);
    const typed = Number(v);
    const { min, max } = places(p);
    this.creatorsNote.set(v === null || v === '' || !Number.isFinite(typed) ? ''
      : typed < min ? `The ${p.name} package needs at least ${min} creators, so this is priced for ${min}.`
      : typed > max ? `The ${p.name} package takes up to ${max} creators, so this is priced for ${max}.` : '');
  }
  minimumText(p: PackageInfo) { return minimumText(ratesOf(p)); }
  ratesText(p: PackageInfo) { return ratesText(ratesOf(p)); }
  payoutText(p: PackageInfo | null = this.chosenPackage()) { return hoursText(p?.payout_hours ?? 48); }
  /** What a typical video earns in this package, from the package's typical numbers. */
  typicalPay(p: PackageInfo) { return p.typical ? earnings(ratesOf(p), p.typical).total : null; }
  /** Rough cost to the brand per 1,000 views for a typical video (creator pay only). */
  typicalCostPer1k(p: PackageInfo) { const t = this.typicalPay(p); return t && p.typical?.views ? Math.round((t / p.typical.views) * 1000) : null; }
  keptText(p: PackageInfo | null = this.chosenPackage()) {
    const pct = Number(p?.holdback_pct) || 0;
    return pct > 0 ? `${pct}% of what a creator earns is kept until day ${p?.holdback_days ?? 30}, and paid only if the video is still up` : '';
  }

  range(p: PackageInfo) {
    return p.max_budget == null ? `${naira(p.min_budget)}+` : `${naira(p.min_budget)} – ${naira(p.max_budget)}`;
  }

  /** What one creator is paid per post on a priced package, e.g. "₦5,000 – ₦10,000 per creator, per post". */
  perCreator(p: PackageInfo) {
    const base = Number(p.base_fee) || 0;
    if (!base) return '';
    const max = Number(p.max_fee ?? p.base_fee) || base;
    return max > base ? `${naira(base)} – ${naira(max)} per creator, per post` : `${naira(base)} per creator, per post`;
  }

  /** The creator money a priced package holds: every place it pays for at the most a creator can earn. */
  packageCreatorTotal(p: PackageInfo) { return p.shared_pool ? Number(p.min_budget) || 0 : this.creatorsFor(p) * (Number(p.max_fee ?? p.base_fee) || 0); }
  /** The service fee on top, worked out as the server does (creator money × fee %, to the kobo). */
  /** The service fee rate as shown to brands (e.g. 12.4). */
  feePct() { return Number(this.platform.platformFeePct()) || 0; }
  packageFee(p: PackageInfo) { return Math.round(this.packageCreatorTotal(p) * (Number(this.platform.platformFeePct()) || 0)) / 100; }
  /** What the brand pays for a package, fee included, e.g. "₦66,000". */
  packagePrice(p: PackageInfo) { return naira(this.packageCreatorTotal(p) + this.packageFee(p)); }

  /** How many creators a package pays for: the top of its range in whole places (the server decides the same way). */
  creatorsFor(p: PackageInfo | null = this.chosenPackage()): number {
    if (!p) return 0;
    // Pay for results: the brand's choice for the chosen package; the smallest campaign on the other cards.
    if (isResults(p)) return p.key === this.form.package_key ? clampCreators(p, this.form.creators_count) : places(p).min;
    const perPlace = Number(p.max_fee ?? p.base_fee) || 0;
    if (!(perPlace > 0)) return 0;
    return Math.max(1, p.max_budget != null ? Math.floor(Number(p.max_budget) / perPlace) : Math.ceil(Number(p.min_budget) / perPlace));
  }

  /** A package's selling points. Its follower range is shown above from the real limits, so a written copy is left out. */
  perks(p: PackageInfo): string[] | null {
    // The follower range and the number of creators are shown above from the real limits, so written copies are left out.
    const list = (p.features ?? []).filter((f) => !(this.followers(p) && /^[\d,\s–+-]+followers$/i.test(f.trim())) && !/^\d+ creators$/i.test(f.trim()));
    return list.length ? list : null;
  }
  reviewReasons(flags: string[]): string { return flags.map((f) => REVIEW_REASONS[f] ?? f.replace(/_/g, ' ')).join(' and '); }

  followers(p: PackageInfo) {
    if (p.min_followers == null && p.max_followers == null) return '';
    return p.max_followers == null ? `${p.min_followers!.toLocaleString()}+ followers` : `${(p.min_followers ?? 0).toLocaleString()}–${p.max_followers.toLocaleString()} followers`;
  }

  /* ---------------------------------------------------------- lists & chips */

  toggle(list: string[], v: string) { const i = list.indexOf(v); i >= 0 ? list.splice(i, 1) : list.push(v); }

  addDeliverable() { this.form.deliverables.push({ content_type: 'post', platform: 'instagram', quantity: 1, rate_per_post: 0 }); }
  removeDeliverable(i: number) { this.form.deliverables.splice(i, 1); }
  addMilestone() {
    const n = this.form.reward_milestones.length + 1;
    this.form.reward_milestones.push({ id: `m${n}`, metric: 'views', threshold: 1000 * n, amount: 0 });
  }
  removeMilestone(i: number) { this.form.reward_milestones.splice(i, 1); }
  setBonus(on: boolean) {
    this.bonusOn = on;
    if (on && !this.form.bonus_rule) this.form.bonus_rule = { metric: 'views', threshold: 10000, split: 'proportional' };
  }
  isTrending(m: Milestone) { return m.metric === 'trending'; }

  /* ------------------------------------------------- priced package platforms */

  platformName(p: string) { return p === 'twitter' ? 'X (Twitter)' : p.charAt(0).toUpperCase() + p.slice(1); }
  togglePlatform(p: string) { this.toggle(this.form.platforms, p); }
  priority(p: string) { return this.form.platforms.indexOf(p) + 1; }
  movePlatform(i: number, by: -1 | 1) {
    const l = this.form.platforms, j = i + by;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
  }
  /** What one creator earns per post and in total, straight from the package. */
  fee() {
    const p = this.chosenPackage();
    // One post per creator, on any one of the selected platforms: more platforms never multiplies the fee.
    const base = Number(p?.base_fee) || 0, max = Number(p?.max_fee ?? p?.base_fee) || 0;
    return { base, max, extra: Math.max(0, max - base), posts: 1, baseTotal: base, maxTotal: max, extraTotal: Math.max(0, max - base) };
  }
  creators() { return this.priced() ? this.creatorsFor() : Math.max(0, Math.floor(Number(this.form.creators_count) || 0)); }
  escrowMax() { return this.pool() ? Number(this.chosenPackage()?.min_budget) || 0 : this.fee().maxTotal * this.creators(); }
  baseBudget() { return this.fee().baseTotal * this.creators(); }
  extraBudget() { return this.fee().extraTotal * this.creators(); }
  /** The package's tiers, or its single milestone as one tier worth all of the extra. */
  tiers(): { metric: string; threshold: number; share: number }[] {
    const p = this.chosenPackage();
    if (p?.milestone_tiers?.length) return p.milestone_tiers;
    return p?.milestone_metric ? [{ metric: p.milestone_metric, threshold: Number(p.milestone_threshold) || 1, share: 100 }] : [];
  }
  tierText(t: { metric: string; threshold: number }) { return t.metric === 'trending' ? 'the post trends' : `${Number(t.threshold).toLocaleString()} ${t.metric}`; }
  /** What each tier adds for one creator, so the brand sees where the extra goes. */
  tierRows() {
    const extra = this.fee().extraTotal;
    return this.tiers().map((t) => ({ label: t.metric === 'trending' ? 'The post trends' : `${Number(t.threshold).toLocaleString()} ${t.metric}`, amount: Math.round(extra * t.share) / 100 }));
  }
  milestoneText() {
    const t = this.tiers();
    if (!t.length) return '';
    if (t.length === 1) return t[0].metric === 'trending' ? 'the post trends' : `the post reaches ${Number(t[0].threshold).toLocaleString()} ${t[0].metric}`;
    return `the post reaches ${t.map((x) => this.tierText(x)).join(', then ')}`;
  }
  delayText() {
    const h = this.chosenPackage()?.bonus_delay_hours;
    if (!h) return '';
    return h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hours`;
  }

  /* ------------------------------------------------------------ what fits */

  perCreatorBase() { return this.form.deliverables.reduce((t, d: Deliverable) => t + (Number(d.quantity) || 0) * (Number(d.rate_per_post) || 0), 0); }
  milestoneTotal() { return this.form.reward_milestones.reduce((t, m) => t + (Number(m.amount) || 0), 0); }
  creatorsByBase() { const p = this.perCreatorBase(); return p > 0 ? Math.floor((Number(this.form.base_fee_budget) || 0) / p) : 0; }
  creatorsByReward() { const p = this.milestoneTotal(); return p > 0 ? Math.floor((Number(this.form.reward_pool_budget) || 0) / p) : 0; }
  creatorBudget() { if (this.priced()) return this.escrowMax(); return (Number(this.form.base_fee_budget) || 0) + (Number(this.form.reward_pool_budget) || 0) + (this.bonusOn ? Number(this.form.bonus_pool_budget) || 0 : 0); }


  /* ----------------------------------------------------------------- submit */

  async submit() {
    const id = this.campaignId();
    if (!id) return;
    this.busy.set('submit');
    this.problems.set([]);
    try {
      this.summary.set(await this.api.submit(id));
    } catch (e: any) {
      const list: string[] | undefined = e?.error?.errors;
      this.problems.set(list?.length ? list : [errText(e, 'Could not submit the campaign.')]);
    } finally {
      this.busy.set(null);
    }
  }

  async pay() {
    const id = this.campaignId();
    if (!id) return;
    this.busy.set('pay');
    try {
      const outcome = await this.api.pay(id, (s) => this.payStep.set(s === 'starting' ? 'Starting payment…' : s === 'card' ? 'Waiting for your card payment…' : 'Confirming payment…'));
      if (outcome === 'paid') {
        this.toast.show('Payment received. Your campaign is live.', 'success');
        this.router.navigate(['/home/plan', id]);
      } else if (outcome === 'pending') {
        this.toast.show('Your payment is being confirmed. We will notify you when the campaign is live.', 'info', 6000);
        this.router.navigate(['/home/plan', id]);
      }
    } catch (e: any) {
      this.toast.show(errText(e, 'The payment could not be started.'), 'error');
    } finally {
      this.busy.set(null);
      this.payStep.set('');
    }
  }
}
