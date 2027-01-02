import { vi } from 'vitest';
import { provideTestSettings } from '../../../core/testing/settings';
import { PlatformSettingsService } from '../../../core/services/settings/platform-settings.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlanWizard } from './plan-wizard';
import { PackageCampaignService } from '../../../core/services/package/package-campaign.service';
import { ToastService } from '../../../components/toast/toast.service';

describe('PlanWizard', () => {
  const setup = () => {
    const api = { packages: async () => [], connectablePlatforms: async () => ['twitter'] };
    TestBed.configureTestingModule({
      imports: [PlanWizard],
      providers: [provideTestSettings(), provideRouter([]), { provide: PackageCampaignService, useValue: api }, { provide: ToastService, useValue: { show: () => undefined } }],
    });
    return TestBed.createComponent(PlanWizard).componentInstance;
  };

  it('notices the package changing after the page is already showing', () => {
    // A computed() over the plain form object kept the first answer (no package) forever.
    const wizard = setup();
    wizard.packages.set([{ key: 'basic', name: 'Basic', base_fee: 3000 } as any, { key: 'starter', name: 'Starter', base_fee: 6000 } as any]);
    expect(wizard.chosenPackage()).toBeNull();
    expect(wizard.priced()).toBe(false);
    wizard.form.package_key = 'basic';
    expect(wizard.chosenPackage()?.name).toBe('Basic');
    expect(wizard.priced()).toBe(true);
    wizard.form.package_key = 'starter';
    expect(wizard.chosenPackage()?.name).toBe('Starter');
  });

  it('locks platforms creators cannot connect, unless already on the draft', () => {
    const wizard = setup();
    wizard.connectable.set(['twitter']);
    expect(wizard.platformLocked('instagram')).toBe(true);
    expect(wizard.platformLocked('twitter')).toBe(false);
    wizard.form.platforms = ['instagram'];
    expect(wizard.platformLocked('instagram')).toBe(false); // can still be removed
    expect(wizard.unavailableChosen()).toEqual(['instagram']);
  });

  it('asks for a package before leaving step 1', async () => {
    const wizard = setup();
    await wizard.next();
    expect(wizard.problems()).toEqual(['Say what the campaign is for: a product or a TikTok sound.', 'Choose a package to continue.']);
    expect(wizard.step()).toBe(0);
  });

  describe('problems are shown on the step they belong to', () => {
    const ready = () => {
      const w = setup();
      w.packages.set([{ key: 'basic', name: 'Basic', base_fee: 3000 } as any]);
      w.form.package_key = 'basic';
      w.form.campaign_type = 'product';
      vi.spyOn(w, 'save').mockResolvedValue(true);
      w.step.set(1);
      return w;
    };
    const fill = (w: PlanWizard) => Object.assign(w.form, { name: 'Glow', product: 'Glow Butter', niches: ['Lifestyle'] });

    it('will not leave "About the campaign" with required answers empty, and saves nothing', async () => {
      const w = ready();
      await w.next();
      expect(w.step()).toBe(1);
      expect(w.problems()).toEqual(['Give the campaign a name.', 'Fill in "Brand, product or service".', 'Choose at least one creator niche.']);
      expect(w.save).not.toHaveBeenCalled();
    });

    it('brings the problems into view: they are listed above the form, far from the button', async () => {
      const scroll = vi.fn();
      const before = (HTMLElement.prototype as any).scrollIntoView;
      (HTMLElement.prototype as any).scrollIntoView = scroll;
      try {
        setup();
        const f = TestBed.createComponent(PlanWizard);
        f.detectChanges();
        await f.whenStable();
        expect(scroll).not.toHaveBeenCalled();
        await f.componentInstance.next();
        f.detectChanges();
        await f.whenStable();
        expect(scroll).toHaveBeenCalledTimes(1);
      } finally { (HTMLElement.prototype as any).scrollIntoView = before; }
    });

    it('refuses dates that are missing, back to front or already over', async () => {
      const w = ready();
      fill(w);
      Object.assign(w.form, { start_date: '2020-11-01', end_date: '2020-11-20' });
      expect(w.stepProblems(1)).toEqual(['Choose an end date after today.']);
      Object.assign(w.form, { start_date: '2999-02-01', end_date: '2999-01-01' });
      expect(w.stepProblems(1)).toEqual(['The end date must be after the start date.']);
      w.form.end_date = '';
      expect(w.stepProblems(1)).toEqual(['Set the campaign start and end dates.']);
    });

    it('goes on once the step is complete, then asks for a platform', async () => {
      const w = ready();
      fill(w);
      await w.next();
      expect(w.step()).toBe(2);
      await w.next();
      expect(w.step()).toBe(2);
      expect(w.problems()).toEqual(['Choose at least one platform.']);
    });

    it('jumping ahead stops at the first unfinished step', async () => {
      const w = ready();
      w.step.set(0);
      await w.openStep(3);
      expect(w.step()).toBe(1);
      expect(w.problems()).toContain('Give the campaign a name.');
    });
  });

  it('says when the number of creators had to change to fit the package', () => {
    const w = setup();
    w.packages.set([{ key: 'rising', name: 'Rising', pay_model: 'results', base_fee: 500, max_fee: 1000, min_budget: 5000, max_budget: 20000 } as any]);
    w.form.package_key = 'rising';
    const { min } = w.places();
    w.setCreators(min - 1);
    expect(w.form.creators_count).toBe(min);
    expect(w.creatorsNote()).toContain(`needs at least ${min} creators`);
    w.setCreators(min);
    expect(w.creatorsNote()).toBe('');
  });

  it('shows one follower range per package, the real one', () => {
    const w = setup();
    const p = { min_followers: 100, max_followers: 999, features: ['300 - 999 followers', 'Paid 48 hours after posting'] } as any;
    expect(w.perks(p)).toEqual(['Paid 48 hours after posting']);
    expect(w.perks({ ...p, min_followers: null, max_followers: null })).toHaveLength(2);
    expect(w.perks({ ...p, features: ['1,000 - 4,999 followers'] })).toBeNull();
  });

  it('explains a review in words, not codes', () => {
    expect(setup().reviewReasons(['budget_outside_package_range', 'high_budget'])).toBe("its budget is outside the package's usual range and its budget is high");
  });

  describe('how many creators a package pays for', () => {
    const basic = { key: 'basic', name: 'Basic', base_fee: 5000, max_fee: 10000, min_budget: 75000, max_budget: 150000 } as any;

    it('shows the per-creator fee and the number of creators on the package card', () => {
      const wizard = setup();
      expect(wizard.perCreator(basic)).toBe('₦5,000 – ₦10,000 per creator, per post');
      expect(wizard.creatorsFor(basic)).toBe(15);
      expect(wizard.packagePrice(basic)).toBe('₦150,000'); // fee not known yet: creator money only
    });

    it('shows the price with the service fee included, as the brand will pay it', () => {
      const wizard = setup();
      (TestBed.inject(PlatformSettingsService) as any)._values.update((v: any) => ({ ...v, platform_fee_pct: 10 }));
      expect(wizard.packageFee(basic)).toBe(15000);
      expect(wizard.packagePrice(basic)).toBe('₦165,000');
    });

    it('breaks the card price down into creator money and the service fee, at the current rate', async () => {
      setup();
      const fixture = TestBed.createComponent(PlanWizard);
      fixture.detectChanges();
      await fixture.whenStable();
      (TestBed.inject(PlatformSettingsService) as any)._values.update((v: any) => ({ ...v, platform_fee_pct: 12.4 }));
      fixture.componentInstance.loading.set(false);
      fixture.componentInstance.packages.set([basic]);
      fixture.detectChanges();
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('₦150,000 for creators + ₦18,600 service fee (12.4%)');
      expect(text).toContain('₦168,600');
      expect(text).toContain('Creators keep 100% of their fee');
    });

    it('takes the count from the package, not the brand: the top of the range in whole places', () => {
      const wizard = setup();
      wizard.packages.set([basic, { ...basic, key: 'starter', name: 'Starter', max_budget: 750000 }]);
      wizard.pickPackage(basic);
      expect(wizard.form.creators_count).toBe(15);
      expect(wizard.creators()).toBe(15);
      expect(wizard.escrowMax()).toBe(150000);
      wizard.pickPackage(wizard.packages()[1]);
      expect(wizard.creators()).toBe(75);
    });

    it('does not change with the number of platforms', () => {
      const wizard = setup();
      wizard.packages.set([basic]);
      wizard.pickPackage(basic);
      wizard.form.platforms = ['twitter', 'instagram', 'facebook'];
      expect(wizard.escrowMax()).toBe(150000);
    });

    it('uses the minimum, rounded up, when a package has no top', () => {
      const wizard = setup();
      expect(wizard.creatorsFor({ ...basic, max_budget: null })).toBe(8);
    });
  });

  it('asks what happens to unearned bonuses, defaulting to returning them, and sends the choice', () => {
    const wizard = setup();
    expect(wizard.form.unclaimed_bonus).toBe('return');
    wizard.form.unclaimed_bonus = 'reopen';
    expect((wizard as any).payload().unclaimed_bonus).toBe('reopen');
  });

  it('lets the brand choose draft review where the package allows, off by default, and sends the choice', () => {
    const wizard = setup();
    expect(wizard.form.draft_review).toBe(false);
    expect((wizard as any).payload().draft_review).toBe(false);
    wizard.form.draft_review = true;
    expect(wizard.reviewOn()).toBe(true);
    expect((wizard as any).payload().draft_review).toBe(true);
  });

  it('does not send a choice when the package fixes draft review, and reads older packages', () => {
    const wizard = setup();
    const pkg = (mode: any, old?: boolean) => ({ key: 'p', draft_review_mode: mode, draft_review: old }) as any;
    wizard.packages.set([pkg('always')]);
    wizard.form.package_key = 'p';
    expect(wizard.reviewOn()).toBe(true);
    expect('draft_review' in (wizard as any).payload()).toBe(false);
    wizard.packages.set([pkg('never')]);
    wizard.form.draft_review = true;
    expect(wizard.reviewOn()).toBe(false);
    expect(wizard.reviewMode(pkg(undefined, false))).toBe('never');
    expect(wizard.reviewMode(pkg(undefined, true))).toBe('choose');
  });

  it('shows the choice on the brief, and that drafts are protected once review is on', async () => {
    const fx = TestBed.configureTestingModule({
      imports: [PlanWizard],
      providers: [provideTestSettings(), provideRouter([]), { provide: PackageCampaignService, useValue: { packages: async () => [], connectablePlatforms: async () => ['twitter'] } }, { provide: ToastService, useValue: { show: () => undefined } }],
    }).createComponent(PlanWizard);
    const w = fx.componentInstance;
    fx.detectChanges();
    await vi.waitFor(() => expect(w.loading()).toBe(false));
    w.step.set(1);
    fx.detectChanges();
    await fx.whenStable();
    const el = fx.nativeElement as HTMLElement;
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    expect(text()).toContain('How should creators post?');
    expect(text()).toContain('Post straight away');
    expect(text()).not.toContain('Drafts are protected');
    (el.querySelectorAll('input[name="draft_review"]')[1] as HTMLInputElement).click();
    fx.detectChanges();
    await fx.whenStable();
    fx.detectChanges();
    expect(w.form.draft_review).toBe(true);
    expect(text()).toContain('Drafts are protected');
    expect(text()).toContain("the creator's @username");
  });

  it('sends the brief: hashtags, link, and handles only for the platforms still chosen', () => {
    const wizard = setup();
    expect(wizard.form.hash_tags).toEqual(['#ad']); // paid posts are labelled from the start
    wizard.form.platforms = ['instagram'];
    wizard.form.link = 'kicksco.ng';
    wizard.form.brief_details = { handles: { instagram: ' @kicksco ', twitter: '@old' }, dos: 'Show the sole', donts: '', promo_code: 'KICKS10', notes: '', sound_url: '', sound_part: '', sound_example_url: '', sound_rights: false, caption: '', requirements: '', vibe: '', materials_after_accept: true };
    wizard.addChip('hash_tags', 'Sneaker Drop');
    const body: any = (wizard as any).payload();
    expect(body.hash_tags).toEqual(['#ad', '#SneakerDrop']);
    expect(body.link).toBe('kicksco.ng');
    expect(body.brief_details).toEqual({ handles: { instagram: '@kicksco' }, dos: 'Show the sole', donts: '', promo_code: 'KICKS10', notes: '', sound_url: '', sound_part: '', sound_example_url: '', sound_rights: false, caption: '', requirements: '', vibe: '', materials_after_accept: true });
  });

  it('sends the sound only with the "Push a song" goal; without it the sound is kept in the form but not saved', () => {
    const wizard = setup();
    const sound = { sound_url: 'https://www.tiktok.com/music/Hook-123', sound_part: 'the hook', sound_example_url: 'https://www.tiktok.com/@a/video/1', sound_rights: true };
    wizard.addObjective('Push a song');
    Object.assign(wizard.form.brief_details, sound);
    expect((wizard as any).payload().brief_details).toMatchObject(sound);
    wizard.toggleObjective('Push a song');
    expect(wizard.soundShown()).toBe(false);
    expect((wizard as any).payload().brief_details).toMatchObject({ sound_url: '', sound_part: '', sound_example_url: '', sound_rights: false });
    expect(wizard.stepProblems(1)).not.toContain('Confirm you own the song or sound, or have permission to promote it.');
    wizard.addObjective('Push a song'); // picked again: what was typed comes back
    expect((wizard as any).payload().brief_details).toMatchObject(sound);
  });

  it('an older campaign with a sound but no song goal keeps it on screen, and removing it clears it', () => {
    const wizard = setup();
    Object.assign(wizard.form.brief_details, { sound_url: 'https://www.tiktok.com/music/Hook-123', sound_rights: true });
    wizard.showSound = true; // as load() sets it
    expect(wizard.soundShown()).toBe(true);
    expect((wizard as any).payload().brief_details.sound_url).toBe('https://www.tiktok.com/music/Hook-123');
    wizard.removeSound();
    expect(wizard.soundShown()).toBe(false);
    expect((wizard as any).payload().brief_details).toMatchObject({ sound_url: '', sound_rights: false });
  });

  it('offers the four goals brands come for, and each sets up what it needs', () => {
    const w = setup();
    expect(w.objectiveChoices).toEqual(['Get seen by more people', 'Launch something new', 'Push a song', 'Get sales or sign-ups']);
    w.addObjective('Push a song');
    expect(w.soundShown()).toBe(true);
    w.addObjective('Get sales or sign-ups');
    expect(w.showMore).toBe(false); // the promo code shows beside the link instead
    expect(w.form.objectives).toBe('Push a song. Get sales or sign-ups');
  });

  it('turns a goal off again when its chip is tapped twice, keeping the rest of what was typed', () => {
    const w = setup();
    w.toggleObjective('Push a song');
    w.toggleObjective('Get sales or sign-ups');
    w.form.objectives += '. Mostly Lagos students';
    expect(w.hasObjective('Push a song')).toBe(true);
    w.toggleObjective('Get sales or sign-ups');
    expect(w.form.objectives).toBe('Push a song. Mostly Lagos students');
    w.toggleObjective('Push a song');
    expect(w.form.objectives).toBe('Mostly Lagos students');
    w.form.objectives = 'We want to push a song fast';
    w.toggleObjective('Push a song');
    expect(w.hasObjective('Push a song')).toBe(false);
  });

  it('words the questions for the goal: a song asks for the song and artist, not a product', () => {
    const w = setup();
    expect(w.copy().productLabel).toBe('Brand, product or service');
    w.toggleObjective('Get sales or sign-ups');
    expect(w.copy().productLabel).toBe('What you sell');
    w.toggleObjective('Launch something new');
    expect(w.copy().productLabel).toBe("What you're launching");
    w.toggleObjective('Push a song');
    expect(w.briefKind()).toBe('song');
    expect(w.copy()).toMatchObject({ productLabel: 'Song and artist', aboutLabel: 'About the song', linkLabel: 'Where to listen' });
  });

  it('shows a short list of niches that suit the goal, keeps picked ones, and opens the rest on request', () => {
    const w = setup();
    expect(w.shownNiches()).toHaveLength(8);
    expect(w.hiddenNiches()).toBe(12);
    w.toggleObjective('Push a song');
    expect(w.shownNiches()).toContain('Music');
    expect(w.shownNiches()).not.toContain('Cars');
    w.form.niches = ['Cars'];
    expect(w.shownNiches()).toContain('Cars'); // a niche already picked never disappears
    w.showAllNiches = true;
    expect(w.shownNiches()).toHaveLength(20);
    expect(w.hiddenNiches()).toBe(0);
  });

  it('asks for a promo code only for sales, or when one is already set', async () => {
    const fx = TestBed.configureTestingModule({
      imports: [PlanWizard],
      providers: [provideTestSettings(), provideRouter([]), { provide: PackageCampaignService, useValue: { packages: async () => [], connectablePlatforms: async () => ['twitter'] } }, { provide: ToastService, useValue: { show: () => undefined } }],
    }).createComponent(PlanWizard);
    const w = fx.componentInstance;
    fx.detectChanges();
    await vi.waitFor(() => expect(w.loading()).toBe(false));
    w.step.set(1);
    fx.detectChanges();
    const el = fx.nativeElement as HTMLElement;
    const code = () => el.querySelector('input[placeholder="e.g. GLOW15"]');
    const chip = (t: string) => (Array.from(el.querySelectorAll('button.chip')).find((b) => b.textContent?.includes(t)) as HTMLButtonElement).click();
    expect(code()).toBeNull();
    chip('Push a song');
    fx.detectChanges();
    expect(code()).toBeNull();
    chip('Get sales or sign-ups');
    fx.detectChanges();
    expect(code()).not.toBeNull();
  });

  it('makes a launch a 2-week burst, unless the brand already chose dates', () => {
    const w = setup();
    const start = new Date(w.form.start_date);
    w.addObjective('Launch something new');
    expect(Math.round((new Date(w.form.end_date).getTime() - start.getTime()) / 86_400_000)).toBe(14);
    TestBed.resetTestingModule();
    const chosen = setup();
    chosen.form.end_date = '2027-03-01';
    chosen.addObjective('Launch something new');
    expect(chosen.form.end_date).toBe('2027-03-01');
  });

  it('keeps the brief short: no song box without the song goal, and the optional details are one line until opened', async () => {
    const fx = TestBed.configureTestingModule({
      imports: [PlanWizard],
      providers: [provideTestSettings(), provideRouter([]), { provide: PackageCampaignService, useValue: { packages: async () => [], connectablePlatforms: async () => ['twitter'] } }, { provide: ToastService, useValue: { show: () => undefined } }],
    }).createComponent(PlanWizard);
    const w = fx.componentInstance;
    fx.detectChanges();
    await vi.waitFor(() => expect(w.loading()).toBe(false));
    w.step.set(1); // after loading, which opens the first step
    fx.detectChanges();
    const el = fx.nativeElement as HTMLElement;
    const text = () => (el.textContent ?? '').replace(/\s+/g, ' ');
    expect(text()).toContain("What's this campaign for?");
    expect(text().indexOf("What's this campaign for?")).toBeLessThan(text().indexOf('Campaign name'));
    expect(text()).not.toContain('song or sound');
    expect(text()).not.toContain('Song or sound to use');
    expect(text()).toContain('Add more details');
    expect(el.querySelector('textarea[placeholder^="Key messages"]')).toBeNull();
    (Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Add more details')) as HTMLButtonElement).click();
    fx.detectChanges();
    expect(el.querySelector('textarea[placeholder^="Key messages"]')).not.toBeNull();

    // A song push: the questions ask about the song, and the sound box sits right under it.
    (Array.from(el.querySelectorAll('button.chip')).find((b) => b.textContent?.includes('Push a song')) as HTMLButtonElement).click();
    fx.detectChanges();
    expect(text()).toContain('Song and artist');
    expect(text()).toContain('About the song');
    expect(text()).toContain('Song or sound to use');
    expect(text().indexOf('Song or sound to use')).toBeLessThan(text().indexOf('Hashtags'));
    expect(text()).not.toContain('Remove the sound');
    // The rights box appears once there is a link.
    expect(text()).not.toContain('I own this song or sound');
    const soundInput = el.querySelector('input[placeholder^="https://www.tiktok.com/music"]') as HTMLInputElement;
    soundInput.value = 'https://www.tiktok.com/music/Hook-123';
    soundInput.dispatchEvent(new Event('input'));
    fx.detectChanges();
    await fx.whenStable();
    fx.detectChanges();
    expect(text()).toContain('I own this song or sound, or have permission to promote it.');

    // Unpicking the goal hides the song box completely.
    (Array.from(el.querySelectorAll('button.chip')).find((b) => b.textContent?.includes('Push a song')) as HTMLButtonElement).click();
    fx.detectChanges();
    expect(text()).not.toContain('Song or sound to use');
  });

  describe('campaign types', () => {
    it('a TikTok sound campaign: TikTok only, the sound is required, no draft review, and the product fields are not sent', () => {
      const w = setup();
      w.form.platforms = ['instagram'];
      w.form.brief_details.caption = 'typed earlier';
      w.pickType('sound');
      expect(w.form.platforms).toEqual(['tiktok']);
      expect(w.soundShown()).toBe(true);
      expect(w.reviewOn()).toBe(false);
      expect(w.goalChoices()).toEqual([]);
      expect(w.stepProblems(1)).toContain('Add the link to the TikTok sound creators should use.');
      w.form.platforms = ['tiktok', 'instagram'];
      w.form.package_key = 'basic';
      w.packages.set([{ key: 'basic', name: 'Basic', base_fee: 3000 } as any]);
      expect(w.stepProblems(2)).toContain('A TikTok sound campaign runs on TikTok only.');
      const body: any = (w as any).payload();
      expect(body.campaign_type).toBe('sound');
      expect(body.draft_review).toBeUndefined();
      expect(body.brief_details).toMatchObject({ caption: '', requirements: '' });
    });

    it('a product campaign: drafts are reviewed, no song box, and "Push a song" is not a goal', () => {
      const w = setup();
      w.pickType('sound');
      w.pickType('product');
      expect(w.hasObjective('Push a song')).toBe(false);
      expect(w.soundShown()).toBe(false);
      expect(w.reviewOn()).toBe(true);
      expect(w.goalChoices()).not.toContain('Push a song');
      w.form.brief_details.requirements = 'Show the label';
      w.form.brief_details.vibe = 'dance';
      const body: any = (w as any).payload();
      expect(body.brief_details).toMatchObject({ requirements: 'Show the label', vibe: '', sound_url: '' });
    });

    it('a fixed-price package shows its number of creators instead of asking', () => {
      const w = setup();
      const spark = { key: 'spark', name: 'Spark', pay_model: 'results', base_fee: 1000, max_fee: 2000, min_budget: 20000, max_budget: 20000, open_join: true, post_within_days: 3 } as any;
      const flexible = { key: 'old', name: 'Old', pay_model: 'results', base_fee: 1000, max_fee: 2000, min_budget: 20000, max_budget: null } as any;
      w.packages.set([spark, flexible]);
      expect(w.fixedPlaces(spark)).toBe(true);
      expect(w.fixedPlaces(flexible)).toBe(false);
      w.pickPackage(spark);
      expect(w.creators()).toBe(10);
    });
  });

  describe('Open Viral', () => {
    const ov = { key: 'open_viral', name: 'Open Viral', pay_model: 'results', shared_pool: true, open_join: true, base_fee: 0, max_fee: 20000, min_budget: 100000, max_budget: 100000, rate_per_1k_views: 1500, rate_per_comment: 0, rate_per_share: 0, payout_hours: 168 } as any;

    it('is priced as one pool with no places, drops X, and says how posts are paid', () => {
      const w = setup();
      w.packages.set([ov]);
      w.form.platforms = ['twitter', 'tiktok'];
      w.pickPackage(ov);
      expect(w.priced()).toBe(true);
      expect(w.pool()).toBe(true);
      expect(w.fixedPlaces()).toBe(false);
      expect(w.form.creators_count).toBeNull();
      expect(w.form.platforms).toEqual(['tiktok']);
      expect(w.escrowMax()).toBe(100000);
      expect(w.packageCreatorTotal(ov)).toBe(100000);
      expect(w.priceLine()).toContain('pool');
      expect(w.earnText()).toBe('7 days');
      w.form.platforms.push('twitter');
      expect(w.stepProblems(2)).toContain('Open Viral runs on TikTok, Instagram and Facebook. Remove X.');
    });
  });
});
