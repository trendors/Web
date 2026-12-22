import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Legal } from './legal';
import { PlatformSettingsService } from '../../core/services/settings/platform-settings.service';
import { signal } from '@angular/core';

function render(doc: 'terms' | 'privacy' | 'acceptable-use') {
  TestBed.configureTestingModule({
    imports: [Legal],
    providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { data: { doc } } } }, { provide: PlatformSettingsService, useValue: { platformFeePct: signal(12.4) } }],
  });
  const f = TestBed.createComponent(Legal);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('Legal pages', () => {
  it('shows the Terms with the current fee (from the admin setting) and contact', () => {
    const el = render('terms');
    expect(el.querySelector('h1')?.textContent).toContain('Terms of Service');
    expect(el.textContent).toContain('The fee is currently 12.4% of the');
    expect(el.textContent).toContain('info@trendors.app');
    expect(el.textContent).toContain('Rivers State');
  });

  it('shows the Privacy Policy with each TikTok permission', () => {
    const el = render('privacy');
    expect(el.querySelector('h1')?.textContent).toContain('Privacy Policy');
    for (const s of ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list']) expect(el.textContent).toContain(s);
    expect(el.textContent).toContain('Nigeria Data Protection Act 2023');
    // The weekly read of recent videos (usual views) has to be disclosed, not only the submitted ones.
    expect(el.textContent).toContain('dates and view counts of your recent public videos');
    expect(el.textContent).not.toContain('only the videos you submit');
  });

  it('shows the Acceptable Use Policy', () => {
    const el = render('acceptable-use');
    expect(el.querySelector('h1')?.textContent).toContain('Acceptable Use Policy');
    expect(el.textContent).toContain('Ponzi');
    expect(el.textContent).toContain('launder money');
  });
});
