import { PackageInfo } from '../../core/models/package/package.model';
import { naira } from '../layout/package-campaign/package-format';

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
  perCreator: string;
  followers: string;
  bonus: string;
  features: string[];
}

/** Creator places the package pays for: the top of its budget at the most a creator can earn. */
export function creatorsFor(p: PackageInfo): number {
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

function bonusOf(p: PackageInfo): string {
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

/** Priced packages only (those with a creator fee); the rest are not offered to brands. */
export function priceCards(packages: PackageInfo[], feePct: number): PriceCard[] {
  return packages
    .filter((p) => Number(p.base_fee) > 0)
    .map((p) => {
      const creators = creatorsFor(p);
      const base = Number(p.base_fee) || 0;
      const max = Number(p.max_fee ?? p.base_fee) || base;
      const creatorTotal = creators * max;
      const fee = Math.round(creatorTotal * (Number(feePct) || 0)) / 100;
      return {
        key: p.key,
        name: p.name,
        description: p.description,
        price: naira(creatorTotal + fee),
        creatorMoney: naira(creatorTotal),
        serviceFee: naira(fee),
        creators,
        perCreator: max > base ? `${naira(base)} – ${naira(max)} per creator` : `${naira(base)} per creator`,
        followers: followersOf(p),
        bonus: bonusOf(p),
        features: p.features ?? [],
      };
    });
}
