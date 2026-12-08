/**
 * The only niches there are: brands and creators pick from this same list, so a campaign and a creator
 * never miss each other over spelling. Must match the server's list (trendors-main-service, influncer_profile/niches.ts).
 */
export const NICHES = [
  'Beauty & skincare', 'Fashion', 'Food', 'Tech & gadgets', 'Fitness', 'Health',
  'Lifestyle', 'Travel', 'Gaming', 'Music', 'Comedy & skits', 'Entertainment & Nollywood',
  'Sports & football', 'Education', 'Finance & money', 'Business', 'Parenting & family',
  'Relationships', 'Faith', 'Cars',
] as const;
/** Kept for older imports: the list is the suggestions, and nothing else can be added. */
export const NICHE_SUGGESTIONS: readonly string[] = NICHES;
/** A creator may claim this many (the server enforces the same limit). */
export const MAX_NICHES = 3;
/** A campaign may target this many. */
export const MAX_CAMPAIGN_NICHES = 5;
export const MAX_NICHE_LENGTH = 40;
