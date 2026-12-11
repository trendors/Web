/**
 * Pay for results, worked out the way the server does, for showing brands and creators what a post earns.
 * The server decides what is actually paid; this only explains and estimates.
 */
import { PackageInfo } from '../models/package/package.model';

const n = (v: unknown) => Number(v) || 0;
const round2 = (x: number) => Math.round(x * 100) / 100;
const ngn = (x: number) => '₦' + round2(x).toLocaleString('en-NG', { maximumFractionDigits: 2 });

export const isResults = (p: { pay_model?: string | null } | null | undefined) => p?.pay_model === 'results';

/** How many creators a results package lets the brand choose: enough to reach its smallest campaign, up to its largest. */
export function places(p: Pick<PackageInfo, 'min_budget' | 'max_budget' | 'max_fee'>): { min: number; max: number } {
  const per = n(p.max_fee);
  if (!(per > 0)) return { min: 1, max: 1 };
  const min = Math.max(1, Math.ceil(n(p.min_budget) / per - 1e-9));
  const max = p.max_budget != null ? Math.max(min, Math.floor(n(p.max_budget) / per)) : 200;
  return { min, max };
}

/** The brand's choice of creators kept inside the package's range (the smallest campaign when unset). */
export function clampCreators(p: Parameters<typeof places>[0], wanted: unknown): number {
  const { min, max } = places(p);
  const x = Number(wanted);
  if (!Number.isInteger(x) || x < 1) return min;
  return Math.min(max, Math.max(min, x));
}

export interface Rates { minimum: number; maximum: number; reachLine: number; per1kViews: number; perComment: number; perShare: number; shareCapPct: number }

export function ratesOf(p: PackageInfo): Rates {
  return {
    minimum: n(p.base_fee), maximum: n(p.max_fee), reachLine: n(p.reach_line_views),
    per1kViews: n(p.rate_per_1k_views), perComment: n(p.rate_per_comment), perShare: n(p.rate_per_share), shareCapPct: p.share_cap_pct == null ? 5 : n(p.share_cap_pct),
  };
}

/** What one post with these numbers earns: the minimum only past the reach line, results up to the maximum. */
export function earnings(r: Rates, x: { views: number; comments: number; shares: number }) {
  const shares = Math.min(Math.max(0, Math.floor(x.shares)), Math.floor((Math.max(0, x.views) * r.shareCapPct) / 100));
  const uncapped = (Math.max(0, x.views) / 1000) * r.per1kViews + Math.max(0, x.comments) * r.perComment + shares * r.perShare;
  const results = round2(Math.min(Math.max(0, r.maximum - r.minimum), uncapped));
  const minimum = x.views >= r.reachLine ? r.minimum : 0;
  return { minimum, results, total: round2(minimum + results) };
}

/** "₦20,000 guaranteed once the video reaches 900 views" */
export function minimumText(r: Pick<Rates, 'minimum' | 'reachLine'>) {
  return `${ngn(r.minimum)} guaranteed once the video reaches ${r.reachLine.toLocaleString()} views`;
}

/** "₦2,000 per 1,000 views, ₦30 per comment, ₦60 per share" */
export function ratesText(r: Pick<Rates, 'per1kViews' | 'perComment' | 'perShare'>) {
  return [
    r.per1kViews > 0 ? `${ngn(r.per1kViews)} per 1,000 views` : '',
    r.perComment > 0 ? `${ngn(r.perComment)} per comment` : '',
    r.perShare > 0 ? `${ngn(r.perShare)} per share` : '',
  ].filter(Boolean).join(', ');
}

/** "48 hours" / "2 days" */
export function hoursText(h: number | null | undefined) {
  if (!h) return '';
  return h % 24 === 0 && h >= 48 ? `${h / 24} days` : `${h} hours`;
}
