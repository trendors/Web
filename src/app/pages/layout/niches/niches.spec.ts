import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Niches } from './niches';
import { NichesService } from '../../../core/services/creator/niches.service';
import { ToastService } from '../../../components/toast/toast.service';

describe('Niches & location', () => {
  const setup = async (loc: { location: string | null; audienceLocations: string[]; audiencePendingFrom?: string | null } = { location: null, audienceLocations: [] }) => {
    const api = {
      load: vi.fn(async () => ({ niches: ['Beauty & skincare'], pendingFrom: null as string | null })),
      save: vi.fn(async (n: string[]) => ({ niches: n, pendingFrom: null as string | null })),
      loadLocation: vi.fn(async () => loc),
      saveLocation: vi.fn(async (v: any) => v),
    };
    const toast = { show: vi.fn() };
    TestBed.configureTestingModule({
      imports: [Niches],
      providers: [provideRouter([]), { provide: NichesService, useValue: api }, { provide: ToastService, useValue: toast }],
    });
    const fixture = TestBed.createComponent(Niches);
    await fixture.componentInstance.ngOnInit();
    fixture.detectChanges();
    return { fixture, cmp: fixture.componentInstance, api, toast, el: fixture.nativeElement as HTMLElement };
  };

  it('asks a creator with no audience countries to add them, and says where they live is not matched on', async () => {
    const { el } = await setup();
    expect(el.textContent).toContain('Where you are based');
    expect(el.textContent).toContain('It is not used for matching');
    expect(el.textContent).toContain('Add where your followers are');
  });

  it('says when added niches start to count, after saving', async () => {
    const { cmp, api, toast, fixture, el } = await setup();
    api.save.mockResolvedValueOnce({ niches: ['Beauty & skincare', 'Food'], pendingFrom: '2026-12-05T10:00:00.000Z' });
    cmp.toggle('Food');
    await cmp.save();
    fixture.detectChanges();
    expect(toast.show).toHaveBeenCalledWith('Saved. The niches you added count for matching from 5 Dec.', 'success');
    expect(el.querySelector('.pending-change')!.textContent).toContain('count for matching from 5 Dec');
  });

  it('shows a waiting audience change on load', async () => {
    const { el } = await setup({ location: 'London', audienceLocations: ['Nigeria', 'Ghana'], audiencePendingFrom: '2026-12-05T10:00:00.000Z' });
    expect(el.textContent).toContain('The audience countries you added count for matching from 5 Dec.');
  });

  it('niches come from the fixed list only: tap to pick or unpick, at most 3', async () => {
    const { cmp, el, fixture, toast } = await setup();
    expect(el.querySelector('input[name="niche"]')).toBeNull(); // nothing can be typed
    cmp.toggle('Food'); cmp.toggle('Music');
    expect(cmp.selected()).toEqual(['Beauty & skincare', 'Food', 'Music']);
    cmp.toggle('Travel');
    expect(toast.show).toHaveBeenCalledWith('Choose at most 3 niches.', 'error');
    fixture.detectChanges();
    const travel = [...el.querySelectorAll<HTMLButtonElement>('button.chip')].find((b) => b.textContent!.trim() === 'Travel')!;
    expect(travel.disabled).toBe(true);
    cmp.toggle('Food');
    expect(cmp.selected()).toEqual(['Beauty & skincare', 'Music']);
  });

  it('saves the chosen base and audience countries', async () => {
    const { cmp, api } = await setup();
    cmp.setBase('Nigeria');
    cmp.addAudience('Nigeria');
    cmp.addAudience('Ghana');
    await cmp.saveLocation();
    expect(api.saveLocation).toHaveBeenCalledWith({ location: 'Nigeria', audienceLocations: ['Nigeria', 'Ghana'] });
    expect(cmp.locationDirty()).toBe(false);
  });

  it('does not add the same audience country twice, ignoring case', async () => {
    const { cmp } = await setup();
    cmp.addAudience('Kenya');
    cmp.addAudience('kenya');
    expect(cmp.audience()).toEqual(['Kenya']);
  });

  it('shows what is already saved and has nothing to save until it changes', async () => {
    const { cmp, el } = await setup({ location: 'Ghana', audienceLocations: ['Ghana'] });
    expect(cmp.base()).toBe('Ghana');
    expect(cmp.locationDirty()).toBe(false);
    expect(el.textContent).not.toContain('Add where your followers are');
  });
});
