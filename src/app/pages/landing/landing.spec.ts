import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideTestSettings } from '../../core/testing/settings';
import { Landing } from './landing';

describe('Landing (home page)', () => {
  const render = async () => {
    TestBed.configureTestingModule({
      imports: [Landing],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideTestSettings({ platform_fee_pct: 12.4 })],
    });
    const fixture = TestBed.createComponent(Landing);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
  };
  afterEach(() => { try { localStorage.removeItem('token'); } catch { /* */ } });

  it('makes log in and sign up easy to find, and says what Trendors is', async () => {
    const { el } = await render();
    const links = Array.from(el.querySelectorAll('a')).map((a) => `${a.textContent?.trim()}→${a.getAttribute('href')}`);
    expect(links).toContain('Log in→/login');
    expect(links).toContain('Sign up→/signup');
    expect(links).toContain('Start a campaign→/signup?as=brand');
    expect(links).toContain('I’m a creator→/signup?as=creator');
    expect(el.querySelector('h1')?.textContent).toContain('real results');
  });

  it('shows the live packages as pricing, with the service fee included', async () => {
    const { fixture, el, http } = await render();
    http.expectOne((r) => r.url.endsWith('/campaign-plan/packages')).flush({ data: [{
      id: 1, key: 'basic', name: 'Basic', description: null, min_budget: 30000, max_budget: 60000, min_followers: 1000, max_followers: 5000,
      features: null, managed: false, is_active: true, sort_order: 0, base_fee: 3000, max_fee: 6000, milestone_metric: 'views', milestone_threshold: 5000, bonus_delay_hours: 72,
    }] });
    fixture.detectChanges();
    const text = el.querySelector('#pricing')?.textContent ?? '';
    expect(text).toContain('Basic');
    expect(text).toContain('₦67,440'); // ₦60,000 + 12.4%
    expect(text).toContain('Up to 10 creators');
    expect(text).toContain('(12.4%)');
  });

  it('still offers a way in when prices cannot load', async () => {
    const { fixture, el, http } = await render();
    http.expectOne((r) => r.url.endsWith('/campaign-plan/packages')).flush('down', { status: 503, statusText: 'Down' });
    fixture.detectChanges();
    expect(el.querySelector('#pricing')?.textContent).toContain("Prices couldn't load right now.");
  });

  it('sends someone already signed in straight to the app', async () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    localStorage.setItem('token', `x.${btoa(JSON.stringify({ exp: future }))}.y`);
    TestBed.configureTestingModule({ imports: [Landing], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideTestSettings()] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.createComponent(Landing);
    expect(navigate).toHaveBeenCalledWith(['/home']);
  });
});
