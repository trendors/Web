import { priceCards } from './pricing';

const pkg = (over: any = {}) => ({
  id: 1, key: 'starter', name: 'Starter', description: 'For first campaigns', min_budget: 60000, max_budget: 150000,
  min_followers: 2000, max_followers: 10000, features: ['Drafts approved before posting'], managed: false, is_active: true, sort_order: 1,
  base_fee: 8000, max_fee: 15000, milestone_metric: 'views', milestone_threshold: 10000, bonus_delay_hours: 72, ...over,
});

describe('home page pricing', () => {
  it('shows the full price with the service fee, the same way the wizard works it out', () => {
    const [c] = priceCards([pkg()], 12.4);
    expect(c.creators).toBe(10); // ₦150,000 ÷ ₦15,000
    expect(c.creatorMoney).toBe('₦150,000');
    expect(c.serviceFee).toBe('₦18,600');
    expect(c.price).toBe('₦168,600');
    expect(c.perCreator).toBe('₦8,000 – ₦15,000 per creator');
    expect(c.followers).toBe('Creators with 2,000–10,000 followers');
    expect(c.bonus).toBe('Bonus up to ₦7,000 per creator when a post reaches 10,000 views');
  });

  it('leaves out packages without a creator fee (not offered to brands)', () => {
    expect(priceCards([pkg({ base_fee: null })], 10)).toEqual([]);
  });

  it('shows creator money only while the fee rate is unknown', () => {
    expect(priceCards([pkg()], 0)[0].price).toBe('₦150,000');
  });

  it('pay for results: from the smallest campaign, with the minimum, rates and a typical video', () => {
    const [c] = priceCards([pkg({ key: 'growth', name: 'Growth', min_budget: 200000, max_budget: null, base_fee: 20000, max_fee: 100000, milestone_metric: null, milestone_threshold: null, bonus_delay_hours: null,
      pay_model: 'results', reach_line_views: 900, rate_per_1k_views: 2000, rate_per_comment: 30, rate_per_share: 60, share_cap_pct: 5, payout_hours: 48, typical: { views: 12000, comments: 80, shares: 40 } })], 10);
    expect(c.creators).toBe(2);
    expect(c.price).toBe('From ₦220,000');
    expect(c.bonus).toBe('₦20,000 guaranteed once the video reaches 900 views, plus ₦2,000 per 1,000 views, ₦30 per comment, ₦60 per share · a typical video earns about ₦48,800');
  });

  it('fixed-price packages: one price and a set number of creators', () => {
    const [c] = priceCards([pkg({ key: 'spark', name: 'Spark', min_budget: 20000, max_budget: 20000, base_fee: 1000, max_fee: 2000, milestone_metric: null, open_join: true,
      pay_model: 'results', reach_line_views: 200, rate_per_1k_views: 500, rate_per_comment: 0, rate_per_share: 0 })], 10);
    expect(c.price).toBe('₦22,000');
    expect(c.creatorsLine).toBe('10 creators, first come first served');
  });

  it('Open Viral: one shared pool, no minimum, shown with its price', () => {
    const [c] = priceCards([pkg({ key: 'open_viral', name: 'Open Viral', shared_pool: true, open_join: true, min_budget: 100000, max_budget: 100000, min_followers: 100, max_followers: null,
      base_fee: 0, max_fee: 20000, milestone_metric: null, pay_model: 'results', reach_line_views: 0, rate_per_1k_views: 1500, rate_per_comment: 0, rate_per_share: 0, payout_hours: 168 })], 10);
    expect(c.price).toBe('₦110,000');
    expect(c.creatorMoney).toBe('₦100,000');
    expect(c.creatorsLine).toBe('Anyone eligible can join, one post each');
    expect(c.perCreator).toBe('Up to ₦20,000 per post, from one shared pool');
    expect(c.bonus).toBe('₦1,500 per 1,000 views for 7 days after each post, no minimum: a post nobody watches costs nothing');
    expect(c.features).toEqual([]);
  });

  it('leaves out features that repeat the follower range or the number of creators', () => {
    const [c] = priceCards([pkg({ features: ['100+ followers', '3,000 - 14,999 followers', '5 creators', 'Paid 48 hours after posting'] })], 10);
    expect(c.features).toEqual(['Paid 48 hours after posting']);
  });
});
