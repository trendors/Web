/** Shapes returned by the package-campaign API (campaign-plan, collaboration, content). */

export const CAMPAIGN_PLATFORMS = ['twitter', 'instagram', 'facebook', 'linkedin', 'tiktok', 'youtube'] as const;
/**
 * Platforms a package campaign can ask creators to post on. Which ones can be picked comes from the
 * connectable_platforms setting; the rest (YouTube for now) show as "coming soon".
 */
export const PACKAGE_PLATFORMS = ['twitter', 'instagram', 'facebook', 'tiktok', 'youtube'] as const;
export const DELIVERABLE_PLATFORMS = ['instagram', 'tiktok', 'youtube', 'facebook', 'x'] as const;
export const CONTENT_TYPES = ['reel', 'story', 'post', 'video'] as const;
export const MILESTONE_METRICS = ['views', 'engagement', 'trending'] as const;
export const BONUS_METRICS = ['views', 'engagement', 'verified_posts'] as const;

export type Lifecycle =
  | 'draft' | 'submitted' | 'under_review' | 'awaiting_payment'
  | 'active' | 'closing' | 'completed' | 'cancelled' | 'disputed';

export type UnclaimedBonus = 'return' | 'reopen';

export interface PackageInfo {
  id: number;
  key: string;
  name: string;
  description: string | null;
  min_budget: number | string;
  max_budget: number | string | null;
  min_followers: number | null;
  max_followers: number | null;
  features: string[] | null;
  managed: boolean;
  is_active: boolean;
  sort_order: number;
  /**
   * Draft review: 'choose' (the brand decides per campaign; off unless they ask), 'always', or 'never'.
   * Older servers sent `draft_review` (false = never) instead.
   */
  draft_review_mode?: 'choose' | 'always' | 'never';
  draft_review?: boolean;
  /** Per post. null = this package does not price creators and the brand sets budgets by hand. */
  base_fee: number | string | null;
  max_fee: number | string | null;
  milestone_metric: string | null;
  milestone_threshold: number | null;
  milestone_tiers?: { metric: string; threshold: number; share: number }[] | null;
  bonus_delay_hours: number | null;
  /** 'results' = pay for results: base_fee is the guaranteed minimum (past the reach line), max_fee the most a creator can earn. */
  pay_model?: 'results' | null;
  reach_line_views?: number | null;
  rate_per_1k_views?: number | string | null;
  rate_per_comment?: number | string | null;
  rate_per_share?: number | string | null;
  share_cap_pct?: number | string | null;
  payout_hours?: number | null;
  holdback_pct?: number | string | null;
  holdback_days?: number | null;
  /** Typical numbers for one post in this package. */
  typical?: { views: number; comments: number; shares: number } | null;
  /** First come, first served: creators join by themselves and the first to join fill the places. */
  open_join?: boolean;
  /** First come places: days a creator has to send their draft or post before the place goes to the next creator. */
  post_within_days?: number | null;
  /** Open Viral: one shared pool instead of places; no minimum; each post paid at the end of its window from what is left. */
  shared_pool?: boolean;
}

/** A shared pool's balance: what the brand put in, paid so far, being earned by posts still counting, and left. */
export interface PoolState { total: number; paid: number; earning: number; left: number; posts: number }

/** 'product': promote a product or brand (drafts reviewed); 'sound': push a TikTok sound (TikTok only, no review). */
export type CampaignType = 'product' | 'sound';

/** Pay-for-results terms every creator in a campaign gets. */
export interface ResultsTerms {
  reach_line_views: number; per_1k_views: number; per_comment: number; per_share: number; share_cap_pct: number;
  results_cap: number; holdback_pct: number; holdback_days: number;
  /** Open Viral: paid at the end of each post's window from what is left in the shared pool. */
  pool?: boolean;
}

export interface Milestone { id: string; metric: string; threshold: number; amount: number }
export interface BonusRule { metric: string; threshold: number; split: string }
export interface Deliverable { content_type: string; platform: string; quantity: number; rate_per_post: number }

/** What the wizard edits and sends to POST/PATCH /campaign-plan. */
/** The creative brief creators get (part of every offer). */
export interface CampaignBrief {
  description: string | null;
  /** Platform → the brand's handle there, e.g. { instagram: '@kicksco' }. */
  handles: Record<string, string>;
  hashtags: string[];
  link: string | null;
  promo_code: string | null;
  dos: string | null;
  donts: string | null;
  notes: string | null;
  /** The campaign's type (absent or null on campaigns made before types). */
  type?: CampaignType | null;
  /** Product campaigns: a caption creators can use or adapt, and the post's must-haves. */
  caption?: string | null;
  requirements?: string | null;
  /** A song or sound creators must use, which part, the mood wanted, and an optional video showing the format. */
  sound?: { url: string; part: string | null; example?: string | null; vibe?: string | null } | null;
}

/** What the brand types for the brief beyond the description (sent as brief_details). */
export interface BriefDetailsForm {
  handles: Record<string, string>; dos: string; donts: string; promo_code: string; notes: string;
  sound_url: string; sound_part: string; sound_example_url: string; sound_rights: boolean;
  caption: string; requirements: string; vibe: string;
  /** Keep the brief's photos and videos until a creator accepts (unreleased products). */
  materials_after_accept: boolean;
}

/** A photo or short video on a campaign brief. "use": creators may put it in their post; "reference": to look at. */
export type MaterialUse = 'reference' | 'use';
export interface CampaignMaterial {
  id: number; kind: 'image' | 'video'; use: MaterialUse; note: string | null; duration: number | null;
  /** Signed addresses: the full file, a small square picture, and (when allowed) a download. */
  url: string; thumb: string; download: string | null;
}
/** The materials as the viewer may see them. `browsing` with `afterAccept` gets the count only. */
export interface CampaignMaterials {
  access: 'manage' | 'accepted' | 'browsing'; afterAccept: boolean; total: number; max: number; editable: boolean; items: CampaignMaterial[];
  /** After the campaign ends: when its files will be removed; once they are, how many went. */
  removeOn?: string | null; removed?: { count: number; at: string | null; afterDays: number } | null;
}
export type MaterialTicket =
  | { available: true; uploadUrl: string; params: Record<'image' | 'video', Record<string, string | number>>; maxImageMb: number; maxVideoMb: number; maxSeconds: number; room: number }
  | { available: false; reason: 'not_set_up' };

export interface PlanForm {
  name: string;
  product: string;
  description: string;
  objectives: string;
  usage_rights: string;
  hash_tags: string[];
  link: string;
  brief_details: BriefDetailsForm;
  platforms: string[];
  niches: string[];
  creator_countries?: string[];
  audience_countries: string[];
  follower_min: number | null;
  follower_max: number | null;
  package_key: string;
  campaign_type: CampaignType | '';
  creators_count: number | null;
  /** Review each draft before creators post. Off by default; only sent when the package lets the brand choose. */
  draft_review: boolean;
  /** Bonus money a creator did not earn: back to the brand's wallet, or kept so more creators can join. */
  unclaimed_bonus: UnclaimedBonus;
  platform_priority: string[];
  base_fee_budget: number;
  reward_pool_budget: number;
  bonus_pool_budget: number;
  start_date: string;
  end_date: string;
  deliverables: Deliverable[];
  reward_milestones: Milestone[];
  bonus_rule: BonusRule | null;
}

export interface PlanSummary {
  campaignId: number;
  name: string;
  lifecycle: Lifecycle;
  package: { key: string; name: string; managed: boolean; openJoin?: boolean; postWithinDays?: number | null } | null;
  campaignType?: CampaignType | null;
  /** Open Viral: the shared pool's balance. */
  pool?: PoolState | null;
  creators: number | null;
  unclaimedBonus?: UnclaimedBonus;
  /** Extra full places that unearned bonuses (kept for more creators) have opened so far. */
  extraPlaces?: number;
  platformPriority: string[];
  /** Pay for results: the terms, minimum and maximum per creator, when it pays, and how many creators may be chosen. */
  results?: (ResultsTerms & { minimum: number; maximum: number; payoutHours: number | null; places: { min: number; max: number } | null; typical: { views: number; comments: number; shares: number } | null }) | null;
  packageTerms: { baseFee: number; maxFee: number; milestoneMetric: string | null; milestoneThreshold: number | null; tiers?: { metric: string; threshold: number; share: number }[]; bonusDelayHours: number | null; platformsSelected: number } | null;
  product: string | null;
  objectives: string | null;
  usageRights: string | null;
  brief: string | null;
  briefDetails?: CampaignBrief;
  /** The brand confirmed the rights to the sound. */
  soundRights?: boolean;
  /** The brief's photos and videos stay hidden from creators until they accept. */
  materialsAfterAccept?: boolean;
  rewards: { milestones: Milestone[]; campaignBonusRule: BonusRule | null };
  filters: { niches: string[]; platforms: string[]; creatorCountries: string[]; audienceCountries: string[]; followerMin: number | null; followerMax: number | null };
  deliverables: Deliverable[];
  deadlines: { start: string | null; end: string | null };
  revisionPolicy: { includedRounds: number };
  /** Whether creators send a draft for approval before posting, and who decides (missing on older servers). */
  draftReview?: { mode: 'choose' | 'always' | 'never'; on: boolean };
  compensation: { baseFee: number; rewardPool: number; campaignBonusPool: number; creatorBudget: number };
  charges: { serviceFeePct: number; serviceFee: number; other: { label: string; amount: number }[] };
  totalPayable: number;
  measurement: { days: number; hours: number | null; startsAt: string };
  verification: Record<string, string>;
  cancellationTermsVersion: string;
  review: { status: string | null; reasons: string[]; note: string | null };
  validation: { errors: string[]; flags: string[] };
  note: string;
}

export type CheckoutResult =
  | { status: 'paid'; alreadyPaid: boolean; total: number }
  | { status: 'payment_required'; total: number; balance: number; amount: number; reference: string; accessCode: string | null; authorizationUrl: string | null; email: string };

export interface Transition { id: number; from_state: string; to_state: string; actor_type: string; reason: string | null; createdAt?: string }

export interface OfferTerms {
  lines: Deliverable[];
  /** The brand's brief as it stood when the offer was made (absent on older offers). */
  brief?: CampaignBrief;
  /** Package campaigns: the one post may go on any of these platforms (e.g. "x", "instagram"). */
  platforms?: string[];
  base_fee_total: number;
  reward_allocation: number;
  measurement_days: number | null;
  measurement_hours?: number | null;
  revision_rounds: number | null;
  cancellation_terms_version: string | null;
  usage_rights: string | null;
  due_date: string | null;
  milestones: Milestone[];
  bonus_rule: BonusRule | null;
  /** Pay for results: base_fee_total is the minimum (past the reach line), reward_allocation the most results pay can add. */
  results?: ResultsTerms | null;
  brand_review_days: number;
  auto_approval_days: number;
  cure_period_days: number;
  dispute_window_days: number;
  cancel_earned_fee_policy: string;
  /** False: no draft review, the creator posts straight away. Absent means drafts are reviewed. */
  draft_review?: boolean;
  /** First come places: send the draft (or post) within this many days of joining, and post within this many days of approval. */
  post_within_days?: number;
}

export type CollabState = 'applied' | 'invited' | 'selected' | 'active' | 'completed' | 'declined' | 'not_selected' | 'expired' | 'withdrawn' | 'cancelled';

/** How far a working creator has got, in one step (see the server's roster-progress). */
export type ProgressStep = 'starting' | 'drafting' | 'draft_overdue' | 'review' | 'changes' | 'posting' | 'checking' | 'not_accepted' | 'live' | 'done';
export interface RosterProgress { step: ProgressStep; platform: string | null; date: string | null }
export interface RosterRow { /** Working creators only: their step, and whether they can still be swapped (before any draft). */ progress?: RosterProgress; canSwap?: boolean; id: number; state: CollabState; source: string; pitch: string | null; userId: number; name: string; /** Left after their post went live: they delivered, so they still fill a place. */ deliveredBeforeLeaving?: boolean; outsideFilters: boolean; /** For applicants outside the filters: which ones they miss. */ missed?: string[]; offer: OfferTerms | null; offerExpiresAt: string | null; /** Recent edits to what they match on ("Changed niches 3 days ago"), so the brand can look closer. */ recentChanges?: string[] }
export interface MyCollab { id: number; state: CollabState; source: string; campaignId: number; campaign: string; /** The brand's name. */ brand?: string | null; offer: OfferTerms | null; offerExpiresAt: string | null; acceptedAt: string | null; /** When they applied or were invited. */ createdAt?: string | null }

/** `unset`: failed only because the creator has not filled that part of the profile in, so doing so may fix it. */
/** `preference`: raises the fit score when met, never rules a creator out (audience location). */
export interface Check { key: string; passed: boolean; detail: string; unset?: boolean; preference?: boolean }
export interface Evaluation { eligible: boolean; checks: Check[]; failed: string[]; score: number }
/** What a creator would be offered, short enough for a card. */
export interface TermsSummary {
  /** The one post may go on any of these platforms (package campaigns). */
  anyOf?: string[];
  baseFee: number;
  posts: { content_type: string; platform: string; quantity: number }[];
  rewards: { metric: string; threshold: number; amount: number }[];
  rewardTotal: number;
  windowHours: number | null;
  revisions: number | null;
  dueDate: string | null;
  /** Pay for results. */
  results?: { minimum: number; maximum: number; reachLineViews: number; per1kViews: number; perComment: number; perShare: number; shareCapPct: number; payoutHours: number | null; keptBackPct: number; keptBackDays: number } | null;
}
/** What a campaign asks of creators; the package's follower floor is already included. */
export interface CampaignRequirements { niches: string[]; creatorCountries?: string[]; audienceCountries: string[]; followerMin: number | null; followerMax: number | null; platforms: string[] }
export interface DiscoverRow { terms?: TermsSummary; brief?: CampaignBrief; requirements?: CampaignRequirements; campaignId: number; name: string; product: string | null; platforms: string[]; baseFeeBudget: number; endsAt: string | null; evaluation: Evaluation; /** Why the creator cannot apply at all; null means they may apply, even outside the brand's preferences. */ blockedBy?: string | null;
  /** First come, first served: join now for a place. null when places are given by offer. */
  join?: { places: number | null; placesLeft: number | null; postWithinDays: number | null;
    /** Open Viral: no places, one pool. */
    pool?: { total: number; left: number; perThousand: number; capPerPost: number; earnDays: number } } | null }
export interface Discover {
  eligible: DiscoverRow[]; ineligible?: DiscoverRow[]; ineligibleCount: number;
  /** Set when the creator already has the most campaigns in progress at once: applying is refused until one finishes. */
  atLimit?: { active: number; max: number } | null;
}
/** A connected social account: where, which handle, and how many follow it. */
/** `updatedAt`: when the follower count was last read from the platform. */
export interface CreatorAccount {
  platform: string; handle: string | null; followers: number; verified: boolean; updatedAt?: string | null;
  /** 'bio': added with a bio code and checked by Trendors, not signed in. */ via?: 'bio';
  /** From their recent videos: what a video usually gets, and videos in the last 60 days. */ usualViews?: number | null; recentVideos?: number | null;
}
export interface CreatorMatch { userId: number; name: string; displayName?: string; score: number; checks: Check[]; accounts?: CreatorAccount[]; /** Recent edits to what they match on ("Changed niches 3 days ago"), so the brand can look closer. */ recentChanges?: string[] }
export interface Matches { considered: number; total: number; matches: CreatorMatch[]; excludedBy?: Record<string, number>; suggestion?: string }
/** A creator found by name or handle; `eligible` is false when they miss one of the campaign's filters. */
export interface CreatorSearchHit extends CreatorMatch { eligible: boolean; /** Set when the package's follower range rules them out: they cannot be invited. */ packageProblem?: string | null }
export interface CreatorSearch { query: string; results: CreatorSearchHit[] }
/** A creator's record on Trendors, as a brand sees it. Fields after `cancelled` come from newer servers. */
export interface CreatorRecord {
  completed: number; active: number; cancelled: number;
  dropped?: number; completionRate?: number | null;
  offersAnswered?: number; offersIgnored?: number; offersDeclined?: number;
  results?: { posts: number; views: number; likes: number; comments: number; shares: number; avgViews: number | null; engagementRate: number | null };
  /** Latest accepted campaigns. Another brand's campaign is named only by its package. */
  recent?: { state: string; at: string; title: string; yours: boolean; views: number }[];
  /** Whether they can take an offer now: full at the limit of campaigns in progress, or paused after dropping work. */
  availability?: { active: number; maxActive: number; full: boolean; offersPausedUntil: string | null };
}
export interface CreatorSummary {
  userId: number; name: string; displayName: string; headline: string | null; bio: string | null; location: string | null;
  niches: string[]; audience: { locations: string[]; gender: string | null; ageRange: string | null }; engagementRate: string | null;
  accounts: CreatorAccount[]; totalFollowers: number;
  fit: { score: number; eligible: boolean; checks: Check[] };
  record: CreatorRecord;
  onThisCampaign: { collaborationId: number; state: string } | null;
  /** Set when the package's follower range rules them out: they cannot be invited. */
  packageProblem?: string | null;
  /** Recent edits to what they match on ("Changed niches 3 days ago"), so the brand can look closer. */ recentChanges?: string[];
}

export type ContentState = 'awaiting_submission' | 'in_review' | 'revision_requested' | 'awaiting_publication' | 'rejected' | 'published' | 'verified' | 'cancelled';
export interface ContentItem {
  id: number; content_type: string; platform: string; unit: number; base_fee: number | string;
  state: ContentState; fee_state: string; revision_count: number; due_at: string | null;
  draft_url: string | null; draft_note: string | null; post_url: string | null;
  /** An uploaded draft (private, watermarked with the brand name). Watched through a signed link from draftFile(). */
  draft_file_id?: string | null; draft_file_kind?: 'image' | 'video' | null; draft_file_removed_at?: string | null;
  approved_at: string | null; verified_at: string | null; window_ends_at: string | null; paid_at: string | null;
  /** What the post's caption is missing from the brief (brand handle, hashtags), from the last check. */
  caption_missing?: string[] | null;
}
export interface WorkflowEvent { id: number; from_state: string; to_state: string; actor_type: string; reason: string | null; createdAt?: string }

export interface RewardsView {
  totals: { views: number; engagement: number; trending: number; verifiedPosts: number };
  milestones: (Milestone & { progress: number; current: number; state: string })[];
  /** The newest automatic reading of each post. `automatic` means the platform is read for us, so nobody types numbers in. */
  readings?: { itemId: number; automatic: boolean; latest: { views: number; likes: number; comments: number; shares: number; at: string } | null; inReview: boolean }[];
  windows: { itemId: number; endsAt: string; msLeft: number }[];
  rewards: { id: number; milestone_id: string; amount: number | string; kind: string; state: string }[];
  /** Pay for results: the numbers so far, the reach line, and what is (or will be) paid when. */
  results?: ResultsView | null;
}
export interface ResultsView {
  terms: ResultsTerms & { minimum: number; maximum: number };
  numbers: { views: number; comments: number; shares: number; sharesCounted: number };
  reachLine: { views: number; reached: boolean };
  payAt: string | null;
  decided: boolean;
  minimum: { amount: number; state: 'paid' | 'missed' | 'waiting' };
  resultsPay: { soFar: number; capped: boolean; paid: number };
  keptBack: { amount: number; state: string; releaseAt: string } | null;
  estimatedTotal: number;
}
export interface Dispute { id: number; content_item_id: number | null; reward_id: number | null; opened_by: string; amount: number | string; reason: string; status: string; to_creator: number | string | null; to_brand: number | string | null; resolution_note: string | null; collaboration_id?: number }

export interface MetricInput { views: number; likes: number; comments: number; shares: number; trending: boolean; evidence_url: string; note?: string }

export interface Need { key: string; kind: 'offer' | 'draft' | 'revision' | 'publish'; collaborationId: number; campaign: string; label: string; dueAt: string | null; overdue: boolean }
/** A creator's home: what needs them now, and what they have earned or are waiting on. */
export interface MyWork {
  needsYou: Need[];
  earnings: { basePaid: number; baseComing: number; bonusPaid: number; bonusWaiting: number; nextBonusCheck: string | null; keptBack?: number; reachLineMissed?: number };
}

/** A brand's Home: the steps only they can take, and each open package campaign at a glance. */
export interface BrandHomeNeed { key: string; kind: 'finish' | 'pay' | 'drafts' | 'applicants'; campaignId: number; campaign: string; label: string; count: number }
export interface BrandHomeCampaign {
  campaignId: number; name: string; lifecycle: string; endDate: string | null;
  places: number; filled: number;
  /** Null until the campaign is live. */
  views: number | null; postsLive: number | null; postsPromised: number | null; spent: number | null; funded: number | null;
}
/** Across live and finished campaigns: spent (creator pay plus the fee), views, and so the price of 1,000 views. */
export interface BrandResults { campaigns: number; /** Posts confirmed live. */ videos?: number; views: number; spent: number; costPer1000Views: number | null }
export interface BrandHome { needsYou: BrandHomeNeed[]; campaigns: BrandHomeCampaign[]; results?: BrandResults }

/** A creator's Home: what needs them, money by stage, connected accounts and track record. */
export interface CreatorHomeAccount { platform: string; handle: string | null; followers: number | null; usualViews: number | null; recentVideos: number | null; signedIn: boolean; reconnect: boolean }
/**
 * Setup that stops pay or offers, not a campaign task. `goTo` is a Profile tab; a post opens its collaboration.
 * `amount` (bank only) is the money ready to withdraw, shown with the hide-amounts setting.
 */
export interface SetupNeed { key: string; kind: 'post' | 'reconnect' | 'bank' | 'connect' | 'location' | 'niches'; label: string; sub: string; goTo: 'socials' | 'wallet' | 'niches' | null; collaborationId: number | null; amount?: number }
export interface CreatorHome {
  needsYou: Need[];
  /** Missing on an older server: treated as nothing to set up. */
  setup?: SetupNeed[];
  money: { waiting: number; toEarn: number; withdrawable: number; paidSoFar: number; nextCheck: string | null };
  accounts: CreatorHomeAccount[];
  notConnected: { platform: string; name: string }[];
  record: { finished: number; postsDelivered: number; viewsDelivered: number; onTime: number | null; submitted: number };
}

/** A package campaign at a glance, for its brand. Only verified readings count. */
export interface CampaignPulse {
  reach: { views: number; engagements: number; likes?: number; comments?: number; shares?: number; engagementRate: number | null; viewsLast24h: number; automaticPosts: number; reportedPosts: number; updatedAt: string | null };
  posts: { live: number; promised: number };
  money: { funded: number; paidToCreators: number; reserved: number; bonusPool: number; available: number; returned: number; costPer1000Views: number | null; costPer1000ViewsWithFee?: number | null; costPerEngagement: number | null; costPerLike?: number | null; costPerComment?: number | null; costPerShare?: number | null } | null;
  topPost: { itemId: number; collaborationId: number; creator: string; platform: string; url: string | null; views: number; engagements: number; likes?: number; comments?: number; shares?: number } | null;
  milestones: { reached: number; total: number; next: { creator: string; metric: string; threshold: number; current: number; progress: number; amount: number } | null };
  needsYou: { draftsToReview: number; applicants: number; offersWaiting: number };
}

/** The server's answer to "may I upload a draft": a signed permission per file type, or why not (use a private link). */
export type DraftUploadTicket =
  | { available: true; uploadUrl: string; params: Record<'image' | 'video', Record<string, string | number>>; maxMb: number; maxSeconds: number; brand: string }
  | { available: false; reason: 'off' | 'not_set_up' | 'budget' };
