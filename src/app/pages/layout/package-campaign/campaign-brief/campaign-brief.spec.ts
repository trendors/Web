import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../components/toast/toast.service';
import { CampaignBriefView, hasBrief } from './campaign-brief';

const brief = {
  description: 'Show the new sneakers', handles: { instagram: '@kicksco', twitter: '@kicks_x' }, hashtags: ['#ad', '#SneakerDrop'],
  link: 'https://www.kicksco.ng/drop/', promo_code: 'KICKS10', dos: 'Show the sole', donts: 'No other brands', notes: 'Weekdays only',
};

describe('the brief creators see', () => {
  const render = (b: any = brief) => {
    const toast = { show: vi.fn() };
    TestBed.configureTestingModule({ imports: [CampaignBriefView], providers: [{ provide: ToastService, useValue: toast }] });
    const f = TestBed.createComponent(CampaignBriefView);
    f.componentRef.setInput('brief', b);
    f.detectChanges();
    return { el: f.nativeElement as HTMLElement, toast };
  };

  it('shows what to make, who to tag on each platform, hashtags, link and code', () => {
    const text = (render().el.textContent ?? '').replace(/\s+/g, ' ');
    for (const s of ['Show the new sneakers', 'Say or show', 'Show the sole', 'Avoid', 'No other brands', 'Instagram: @kicksco', '@kicks_x', '#ad #SneakerDrop', 'kicksco.ng/drop', 'KICKS10', 'Weekdays only', 'Label the post as paid']) {
      expect(text).toContain(s);
    }
  });

  it('copies a handle in one tap', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const { el, toast } = render();
    (el.querySelector('button[aria-label="Copy @kicksco"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(toast.show).toHaveBeenCalledWith('Copied @kicksco', 'success', 2000));
    expect(writeText).toHaveBeenCalledWith('@kicksco');
  });

  it('counts as empty when the brand wrote nothing', () => {
    expect(hasBrief({ description: null, handles: {}, hashtags: [], link: null, promo_code: null, dos: null, donts: null, notes: null })).toBe(false);
    expect(hasBrief(null)).toBe(false);
    expect(hasBrief(brief)).toBe(true);
  });
});
