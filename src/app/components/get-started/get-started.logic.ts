export interface Step { id: string; title: string; hint: string; link: string; query?: Record<string, string>; done: boolean }

export interface CreatorFacts {
  xConnected: boolean;
  nichesCount: number;
  matchCount: number | null; // null = not loaded yet
  applied: boolean;
  bankAdded: boolean;
}

/** The creator's first steps, each ticked from what is actually on the account. */
export function creatorSteps(f: CreatorFacts): Step[] {
  return [
    { id: 'x', title: 'Connect X, Instagram or Facebook', hint: 'Campaigns match on your platform and follower count.', link: '/home/profile', query: { tab: 'socials' }, done: f.xConnected },
    { id: 'niches', title: 'Add your niches', hint: 'Campaigns that want your topics show first, and Trendors uses them when picking creators.', link: '/home/profile', query: { tab: 'niches' }, done: f.nichesCount > 0 },
    {
      id: 'apply',
      title: f.matchCount ? `See the ${f.matchCount} campaign${f.matchCount === 1 ? '' : 's'} you can apply for` : 'Browse campaigns you can apply for',
      hint: f.xConnected && f.nichesCount > 0 ? 'Pick one and apply with a short pitch.' : 'Finish the two steps above and matching campaigns will appear.',
      link: '/home/opportunities',
      query: { tab: 'discover' },
      done: f.applied,
    },
    { id: 'bank', title: 'Add your bank account', hint: 'So your earnings can be paid out.', link: '/home/profile', query: { tab: 'wallet' }, done: f.bankAdded },
  ];
}

export interface BrandFacts {
  campaigns: number; // every campaign the brand has, drafts included
  funded: boolean; // money in the wallet, or a campaign already paid for
  creatorsSelected: boolean; // at least one creator chosen on a campaign
}

/** The brand's first steps, each ticked from what is actually on the account. */
export function brandSteps(f: BrandFacts): Step[] {
  return [
    { id: 'campaign', title: 'Create your first campaign', hint: 'Pick a package, set your budget and who you want to reach.', link: '/home/create-campaign', done: f.campaigns > 0 },
    { id: 'fund', title: 'Fund your wallet', hint: 'Pay by card, or top up now so launching is instant.', link: '/home/profile', query: { tab: 'wallet' }, done: f.funded },
    { id: 'review', title: 'Review creator applications', hint: 'Once a campaign is live, creators who fit will apply here.', link: '/home/view-campaign', done: f.creatorsSelected },
  ];
}

export const allDone = (steps: Step[]) => steps.length > 0 && steps.every((s) => s.done);
