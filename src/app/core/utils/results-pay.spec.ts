import { clampCreators, earnings, hoursText, minimumText, places, ratesText } from './results-pay';

const growth = { minimum: 20000, maximum: 100000, reachLine: 900, per1kViews: 2000, perComment: 30, perShare: 60, shareCapPct: 5 };

describe('pay for results (web)', () => {
  it('a typical Growth video: minimum + results', () => {
    expect(earnings(growth, { views: 12000, comments: 80, shares: 40 })).toEqual({ minimum: 20000, results: 28800, total: 48800 });
  });
  it('below the reach line: results only', () => {
    expect(earnings(growth, { views: 700, comments: 4, shares: 0 })).toEqual({ minimum: 0, results: 1520, total: 1520 });
  });
  it('a viral video stops at the maximum', () => {
    expect(earnings(growth, { views: 80000, comments: 600, shares: 300 }).total).toBe(100000);
  });
  it('places: the smallest campaign sets the fewest creators; no top means up to 200', () => {
    expect(places({ min_budget: 25000, max_budget: null, max_fee: 5000 })).toEqual({ min: 5, max: 200 });
    expect(clampCreators({ min_budget: 25000, max_budget: null, max_fee: 5000 }, 2)).toBe(5);
    expect(clampCreators({ min_budget: 25000, max_budget: null, max_fee: 5000 }, 20)).toBe(20);
    expect(clampCreators({ min_budget: 25000, max_budget: null, max_fee: 5000 }, null)).toBe(5);
  });
  it('says it plainly', () => {
    expect(minimumText(growth)).toBe('₦20,000 guaranteed once the video reaches 900 views');
    expect(ratesText(growth)).toBe('₦2,000 per 1,000 views, ₦30 per comment, ₦60 per share');
    expect(hoursText(48)).toBe('2 days');
    expect(hoursText(24)).toBe('24 hours');
  });
});
