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
});
