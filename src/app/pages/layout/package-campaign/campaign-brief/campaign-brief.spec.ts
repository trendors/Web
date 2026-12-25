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

  it('gives the sound to use, which part, and how to use it so it counts', () => {
    const { el } = render({ ...brief, sound: { url: 'https://www.tiktok.com/music/Hook-123', part: 'the hook, 0:45 to 1:00' } });
    const text = (el.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('Use this sound');
    expect(text).toContain('Use the hook, 0:45 to 1:00.');
    expect(text).toContain('not a re-upload');
    expect(el.querySelector('a[href="https://www.tiktok.com/music/Hook-123"]')).not.toBeNull();
    expect(text).not.toContain('See the example');
  });

  it('links the example video when the brand added one', () => {
    const { el } = render({ ...brief, sound: { url: 'https://www.tiktok.com/music/Hook-123', part: null, example: 'https://www.tiktok.com/@artist/video/1' } });
    const text = (el.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('See the example');
    expect(text).toContain('Make your own version of the example.');
    expect(el.querySelector('a[href="https://www.tiktok.com/@artist/video/1"]')).not.toBeNull();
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
