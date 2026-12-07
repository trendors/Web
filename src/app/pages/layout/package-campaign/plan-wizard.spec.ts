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
    expect(wizard.problems()).toEqual(['Choose a package to continue.']);
    expect(wizard.step()).toBe(0);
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

  it('sends the brief: hashtags, link, and handles only for the platforms still chosen', () => {
    const wizard = setup();
    expect(wizard.form.hash_tags).toEqual(['#ad']); // paid posts are labelled from the start
    wizard.form.platforms = ['instagram'];
    wizard.form.link = 'kicksco.ng';
    wizard.form.brief_details = { handles: { instagram: ' @kicksco ', twitter: '@old' }, dos: 'Show the sole', donts: '', promo_code: 'KICKS10', notes: '' };
    wizard.addChip('hash_tags', 'Sneaker Drop');
    const body: any = (wizard as any).payload();
    expect(body.hash_tags).toEqual(['#ad', '#SneakerDrop']);
    expect(body.link).toBe('kicksco.ng');
    expect(body.brief_details).toEqual({ handles: { instagram: '@kicksco' }, dos: 'Show the sole', donts: '', promo_code: 'KICKS10', notes: '' });
  });
});
