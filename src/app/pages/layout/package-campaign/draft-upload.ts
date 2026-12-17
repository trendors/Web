/**
 * Uploading a draft: checked on the phone first (type, size, length), then sent straight to storage with the
 * server's one-time signed permission. The file never passes through the Trendors API, and it is stored private and
 * watermarked with the brand's name. A plain XMLHttpRequest, not HttpClient: the app's interceptors would attach
 * the user's sign-in token to a request leaving for another site, and XHR reports upload progress.
 */
export type DraftKind = 'image' | 'video';

export const kindOf = (file: Pick<File, 'type' | 'name'>): DraftKind | null => {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  // Some phones send HEIC/MOV files without a type.
  if (/\.(mov|mp4|m4v|webm|3gp)$/i.test(file.name)) return 'video';
  if (/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) return 'image';
  return null;
};

/** Why this file cannot be uploaded, in the creator's words, or null when it can. */
export function draftProblem(file: Pick<File, 'type' | 'name' | 'size'>, durationSec: number | null, maxMb: number, maxSeconds: number): string | null {
  const kind = kindOf(file);
  if (!kind) return 'Upload a photo or a video. For anything else, share a private link below.';
  if (file.size > maxMb * 1024 * 1024) return `This file is ${(file.size / 1024 / 1024).toFixed(0)} MB. Uploads can be up to ${maxMb} MB, so share a private link below instead.`;
  if (kind === 'video' && durationSec != null && durationSec > maxSeconds + 0.5) return `This video is ${Math.round(durationSec)} seconds. Uploads can be up to ${maxSeconds} seconds, so share a private link below instead.`;
  return null;
}

/** A video's length, read on the phone. Null when the browser cannot tell (the server checks again). */
export function videoSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const done = (d: number | null) => { URL.revokeObjectURL(url); resolve(d); };
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    v.src = url;
  });
}

/** Sends the file with the signed permission; resolves with the stored file's id. */
export function sendDraft(uploadUrl: string, kind: DraftKind, params: Record<string, string | number>, file: File, onProgress: (pct: number) => void): { done: Promise<string>; cancel: () => void } {
  const xhr = new XMLHttpRequest();
  const done = new Promise<string>((resolve, reject) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(params)) form.append(k, String(v));
    form.append('file', file);
    xhr.open('POST', `${uploadUrl}/${kind}/upload`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    xhr.onload = () => {
      let body: any = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && body?.public_id) { onProgress(100); resolve(String(body.public_id)); }
      else reject(new Error(body?.error?.message ? `Upload failed: ${body.error.message}` : 'Upload failed. Check your connection and try again, or share a private link.'));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again, or share a private link.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.send(form);
  });
  return { done, cancel: () => xhr.abort() };
}
