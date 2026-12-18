import { draftProblem, kindOf } from './draft-upload';

const f = (name: string, type: string, mb: number) => ({ name, type, size: mb * 1024 * 1024 });

describe('draft uploads: checked on the phone before sending', () => {
  it('knows photos and videos, including phone files sent without a type', () => {
    expect(kindOf(f('a.mp4', 'video/mp4', 1))).toBe('video');
    expect(kindOf(f('IMG_1.MOV', '', 1))).toBe('video');
    expect(kindOf(f('IMG_2.HEIC', '', 1))).toBe('image');
    expect(kindOf(f('notes.pdf', 'application/pdf', 1))).toBeNull();
  });

  it('sends anything too big, too long or not media to a private link, saying why', () => {
    expect(draftProblem(f('a.mp4', 'video/mp4', 12), 45, 40, 90)).toBeNull();
    expect(draftProblem(f('a.mp4', 'video/mp4', 55), 45, 40, 90)).toContain('up to 40 MB');
    expect(draftProblem(f('a.mp4', 'video/mp4', 12), 120, 40, 90)).toContain('up to 90 seconds');
    expect(draftProblem(f('a.mp4', 'video/mp4', 12), null, 40, 90)).toBeNull(); // length unknown: the server checks
    expect(draftProblem(f('brief.pdf', 'application/pdf', 1), null, 40, 90)).toContain('photo or a video');
  });
});
