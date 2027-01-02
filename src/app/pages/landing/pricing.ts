import { PackageInfo } from '../../core/models/package/package.model';
import { naira } from '../layout/package-campaign/package-format';
import { earnings, hoursText, isResults, minimumText, places, ratesOf, ratesText } from '../../core/utils/results-pay';

/** One package as the home page shows it. Same arithmetic as the campaign wizard, so the prices match. */
export interface PriceCard {
  key: string;
  name: string;
  description: string | null;
  /** What the brand pays: creator money plus the service fee. */
  price: string;
  creatorMoney: string;
  serviceFee: string;
  creators: number;
  /** "10 creators", "Up to 12 creators", or for a shared pool "Anyone eligible can join". */
  creatorsLine: string;
  perCreator: string;
  followers: string;
  bonus: string;
  features: string[];
}

/** Creator places the package pays for: the top of its budget at the most a creator can earn. */
export function creatorsFor(p: PackageInfo): number {
  if (isResults(p)) return places(p).min;
  const perPlace = Number(p.max_fee ?? p.base_fee) || 0;
  if (!(perPlace > 0)) return 0;
  return Math.max(1, p.max_budget != null ? Math.floor(Number(p.max_budget) / perPlace) : Math.ceil(Number(p.min_budget) / perPlace));
}

function followersOf(p: PackageInfo): string {
  if (p.min_followers == null && p.max_followers == null) return '';
  return p.max_followers == null
    ? `Creators with ${p.min_followers!.toLocaleString('en-NG')}+ followers`
    : `Creators with ${(p.min_followers ?? 0).toLocaleString('en-NG')}–${p.max_followers.toLocaleString('en-NG')} followers`;
}

/** Open Viral: one shared pool, no places, no minimum. */
const isPool = (p: PackageInfo) => !!p.shared_pool;

function bonusOf(p: PackageInfo): string {
  if (isPool(p)) return `${ratesText(ratesOf(p))} for ${hoursText(p.payout_hours ?? 168)} after each post, no minimum: a post nobody watches costs nothing`;
  // Pay for results: the minimum, the rates, and what a typical video earns.
  if (isResults(p)) {
    const r = ratesOf(p);
    const typical = p.typical ? ` · a typical video earns about ${naira(earnings(r, p.typical).total)}` : '';
    return `${minimumText(r)}, plus ${ratesText(r)}${typical}`;
  }
  const base = Number(p.base_fee) || 0;
  const max = Number(p.max_fee) || 0;
  if (!(max > base)) return '';
  const tier = p.milestone_tiers?.length ? [...p.milestone_tiers].sort((a, b) => a.threshold - b.threshold)[0] : null;
  const metric = tier?.metric ?? p.milestone_metric;
  const threshold = tier?.threshold ?? p.milestone_threshold;
  const extra = naira(max - base);
  if (!metric) return `Bonus up to ${extra} per creator for results`;
  if (metric === 'trending') return `Bonus up to ${extra} per creator when a post trends`;
  return `Bonus up to ${extra} per creator when a post reaches ${Number(threshold ?? 0).toLocaleString('en-NG')} ${metric}`;
}

/** Priced packages only (a creator fee, or a shared pool); the rest are not offered to brands. */
export function priceCards(packages: PackageInfo[], feePct: number): PriceCard[] {
  return packages
    .filter((p) => Number(p.base_fee) > 0 || (isPool(p) && Number(p.max_fee) > 0))
    .map((p) => {
      const pool = isPool(p);
      const creators = pool ? 0 : creatorsFor(p);
      const base = Number(p.base_fee) || 0;
      const max = Number(p.max_fee ?? p.base_fee) || base;
      const creatorTotal = pool ? Number(p.min_budget) || 0 : creators * max;
      const fee = Math.round(creatorTotal * (Number(feePct) || 0)) / 100;
      // A fixed-price package (smallest campaign = largest) has one price and a set number of creators.
      const range = places(p);
      const fixed = pool || !isResults(p) || range.min === range.max;
      return {
        key: p.key,
        name: p.name,
        description: p.description,
        price: (fixed ? '' : 'From ') + naira(creatorTotal + fee),
        creatorMoney: naira(creatorTotal),
        serviceFee: naira(fee),
        creators,
        creatorsLine: pool ? 'Anyone eligible can join, one post each' : isResults(p) && fixed ? `${creators} creators${p.open_join ? ', first come first served' : ''}` : `Up to ${creators} creators`,
        perCreator: pool ? `Up to ${naira(max)} per post, from one shared pool` : max > base ? `${naira(base)} – ${naira(max)} per creator` : `${naira(base)} per creator`,
        followers: followersOf(p),
        bonus: bonusOf(p),
        // The follower range and the number of creators are already shown above from the real limits.
        // A shared pool's card already says who joins, the rate, the cap and the 7 days; a first come package already says so.
        features: pool ? [] : (p.features ?? []).filter((f) => !/^[\d,\s–+-]+followers$/i.test(f.trim()) && !/^\d+ creators$/i.test(f.trim()) && !(p.open_join && /first \d+ creators/i.test(f))),
      };
    });
}
