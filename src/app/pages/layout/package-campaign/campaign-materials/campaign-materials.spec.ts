import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../components/toast/toast.service';
import { CampaignMaterial, CampaignMaterials } from '../../../../core/models/package/package.model';
import { PackageCampaignService } from '../../../../core/services/package/package-campaign.service';
import { CampaignMaterialsView, materialProblem } from './campaign-materials';

const item = (over: Partial<CampaignMaterial> = {}): CampaignMaterial => ({
  id: 1, kind: 'image', use: 'reference', note: 'The new bottle', duration: null, url: 'https://view/1', thumb: 'https://thumb/1', download: null, ...over,
});
const view = (over: Partial<CampaignMaterials> = {}): CampaignMaterials => ({ access: 'accepted', afterAccept: false, total: 0, max: 8, editable: false, items: [], ...over });

async function setup(data: CampaignMaterials | Error, api: Record<string, any> = {}) {
  const toast = { show: vi.fn() };
  const calls = { materials: vi.fn(async (_id: number) => { if (data instanceof Error) throw data; return data; }), ...api };
  TestBed.configureTestingModule({
    imports: [CampaignMaterialsView],
    providers: [{ provide: PackageCampaignService, useValue: calls }, { provide: ToastService, useValue: toast }],
  });
  const fx = TestBed.createComponent(CampaignMaterialsView);
  fx.componentRef.setInput('campaignId', 7);
  fx.detectChanges();
  await vi.waitFor(() => expect(calls.materials).toHaveBeenCalledWith(7));
  await fx.whenStable();
  fx.detectChanges();
  const el = fx.nativeElement as HTMLElement;
  return { fx, el, calls, toast, text: () => (el.textContent ?? '').replace(/\s+/g, ' ') };
}

describe('campaign materials', () => {
  it('checks files before upload: photo types and sizes, video size and length', () => {
    const limits = { maxImageMb: 10, maxVideoMb: 100, maxSeconds: 60 };
    const f = (name: string, type: string, mb: number) => ({ name, type, size: mb * 1024 * 1024 });
    expect(materialProblem(f('a.png', 'image/png', 2), null, limits)).toBeNull();
    expect(materialProblem(f('a.heic', 'image/heic', 2), null, limits)).toContain('JPG, PNG or WebP');
    expect(materialProblem(f('a.jpg', 'image/jpeg', 12), null, limits)).toContain('up to 10 MB');
    expect(materialProblem(f('a.mp4', 'video/mp4', 120), 20, limits)).toContain('up to 100 MB');
    expect(materialProblem(f('a.mp4', 'video/mp4', 20), 75, limits)).toContain('up to 60 seconds');
    expect(materialProblem(f('a.pdf', 'application/pdf', 1), null, limits)).toContain('add a photo or a video');
  });

  it('shows nothing when there is nothing to show, or the campaign is not open to the viewer', async () => {
    const a = await setup(view());
    expect(a.el.hidden).toBe(true);
    TestBed.resetTestingModule();
    const b = await setup(new Error('forbidden'));
    expect(b.el.hidden).toBe(true);
  });

  it("in the brand's form, a list that cannot load says so and can be tried again", async () => {
    let fail = true;
    const materials = vi.fn(async () => { if (fail) throw new Error('404'); return view({ access: 'manage', editable: true }); });
    TestBed.configureTestingModule({ imports: [CampaignMaterialsView], providers: [{ provide: PackageCampaignService, useValue: { materials } }, { provide: ToastService, useValue: { show: vi.fn() } }] });
    const fx = TestBed.createComponent(CampaignMaterialsView);
    fx.componentRef.setInput('campaignId', 7);
    fx.componentRef.setInput('editor', true);
    fx.detectChanges();
    await vi.waitFor(() => expect(materials).toHaveBeenCalled());
    await fx.whenStable();
    fx.detectChanges();
    const el = fx.nativeElement as HTMLElement;
    expect(el.hidden).toBe(false);
    expect(el.textContent).toContain('Photos and videos could not load.');
    fail = false;
    (Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Try again')) as HTMLButtonElement).click();
    await vi.waitFor(() => expect(materials).toHaveBeenCalledTimes(2));
    await fx.whenStable();
    fx.detectChanges();
    expect(el.textContent).toContain('Add photos or videos');
  });

  it('after the campaign ends, says when the files go; once gone, says they were removed', async () => {
    const a = await setup(view({ total: 1, items: [item()], removeOn: '2027-02-10T12:00:00Z' }));
    expect(a.text()).toContain('This campaign has ended. These files will be removed on 10 Feb 2027, so download what you need before then.');
    TestBed.resetTestingModule();
    const b = await setup(view({ access: 'manage', removeOn: '2027-02-10T12:00:00Z', total: 1, items: [item()] }));
    expect(b.text()).toContain('These files will be removed on 10 Feb 2027.');
    expect(b.text()).not.toContain('download what you need');
    TestBed.resetTestingModule();
    const c = await setup(view({ access: 'manage', removed: { count: 4, at: '2027-02-10T04:00:00Z', afterDays: 30 } }));
    expect(c.el.hidden).toBe(false);
    expect(c.text()).toContain('4 photos and videos were removed 30 days after this campaign ended.');
    expect(c.el.querySelector('img')).toBeNull();
  });

  it('a creator browsing a campaign that keeps them until acceptance sees how many, not the files', async () => {
    const { el, text } = await setup(view({ access: 'browsing', afterAccept: true, total: 3 }));
    expect(el.hidden).toBe(false);
    expect(text()).toContain("The brand shared 3 photos or videos for this campaign. You'll see them once you accept.");
    expect(el.querySelector('img')).toBeNull();
  });

  it('an accepted creator sees notes, downloads only "use in your post" files, and opens one large', async () => {
    const { fx, el, text } = await setup(view({ total: 2, items: [item({ id: 1, use: 'use', download: 'https://download/1' }), item({ id: 2, kind: 'video', duration: 42, note: 'The look' })] }));
    expect(text()).toContain('The new bottle');
    expect(text()).toContain('Use in your post');
    expect(text()).toContain('0:42');
    expect(Array.from(el.querySelectorAll('a.mat__dl')).map((a) => a.getAttribute('href'))).toEqual(['https://download/1']);
    expect(el.querySelector('textarea')).toBeNull();
    (el.querySelectorAll('button.mat__thumb')[1] as HTMLButtonElement).click();
    fx.detectChanges();
    expect(el.querySelector('[role="dialog"] video')?.getAttribute('src')).toBe('https://view/1');
  });

  it('the brand edits a note and the use, and removes a file', async () => {
    const updateMaterial = vi.fn(async (_c: number, id: number, body: any) => item({ id, ...body }));
    const removeMaterial = vi.fn(async () => ({ removed: 1 }));
    const { fx, el, text } = await setup(view({ access: 'manage', editable: true, total: 1, items: [item({ download: 'https://download/1' })] }), { updateMaterial, removeMaterial });
    expect(text()).toContain('Add photos or videos');
    expect(text()).toContain('1 of 8');
    const note = el.querySelector('textarea') as HTMLTextAreaElement;
    note.value = 'Front label to camera';
    note.dispatchEvent(new Event('blur'));
    await vi.waitFor(() => expect(updateMaterial).toHaveBeenCalledWith(7, 1, { note: 'Front label to camera' }));
    const select = el.querySelector('select') as HTMLSelectElement;
    select.value = 'use';
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(updateMaterial).toHaveBeenCalledWith(7, 1, { use: 'use' }));
    (el.querySelector('button.mat__x') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(removeMaterial).toHaveBeenCalledWith(7, 1));
    await fx.whenStable();
    fx.detectChanges();
    expect(el.querySelector('button.mat__thumb')).toBeNull();
    expect(text()).toContain('0 of 8');
  });

  it('a file over the limit is refused before uploading, with the reason', async () => {
    const materialTicket = vi.fn(async () => ({ available: true, uploadUrl: 'https://cld', params: { image: {}, video: {} }, maxImageMb: 10, maxVideoMb: 100, maxSeconds: 60, room: 8 }));
    const addMaterial = vi.fn();
    const { fx, el, toast } = await setup(view({ access: 'manage', editable: true }), { materialTicket, addMaterial });
    const input = el.querySelector('input[type="file"]') as HTMLInputElement;
    const big = new File([new Uint8Array(11 * 1024 * 1024)], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(input, 'files', { value: [big] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('Photos can be up to 10 MB'), 'error', 6000));
    expect(addMaterial).not.toHaveBeenCalled();
    fx.detectChanges();
    expect(el.querySelector('.mat__item--up')).toBeNull();
  });
});
