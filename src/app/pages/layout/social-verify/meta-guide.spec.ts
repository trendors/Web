import { CHECKLIST, fixFor, PERMISSION_WORDS, TRUST } from './meta-guide';

describe('meta guide', () => {
  it('has a fix for every reason the API reports, except a cancelled sign-in', () => {
    for (const reason of ['not_professional', 'no_instagram_account', 'no_facebook_page', 'permissions_missing', 'connected_to_another_user', 'invalid_state', 'meta_refused', 'connect_failed']) {
      const fix = fixFor('instagram', reason, ['instagram_business_basic']);
      expect(fix?.title).toBeTruthy();
      expect(fix?.steps.length).toBeGreaterThan(0);
    }
    expect(fixFor('instagram', 'cancelled')).toBeNull();
  });

  it('explains missing permissions in plain words, and falls back to the name for unknown ones', () => {
    expect(fixFor('facebook', 'permissions_missing', ['pages_read_user_content', 'something_new'])?.why)
      .toBe('Trendors needs to see likes and comments on your Page posts, something_new.');
  });

  it('tells a personal Instagram account how to switch, and never mentions a Facebook Page', () => {
    const fix = fixFor('instagram', 'not_professional')!;
    expect(fix.steps.join(' ')).toContain('Switch to professional account');
    expect(JSON.stringify([fix, CHECKLIST.instagram])).not.toMatch(/Facebook|Page/);
  });

  it('sends Instagram users back to Instagram, not Facebook settings, when access was switched off', () => {
    expect(fixFor('instagram', 'permissions_missing', ['instagram_business_basic'])!.steps.join(' ')).not.toContain('Facebook');
  });

  it('names the right site in the trust panel', () => {
    expect(TRUST.instagram.cannot[0]).toContain("Instagram's own page");
    expect(TRUST.instagram.control).toContain('Instagram');
    expect(TRUST.facebook.control).toContain('Business integrations');
  });

  it('covers every permission the backend can require', () => {
    for (const p of ['pages_show_list', 'pages_read_engagement', 'pages_read_user_content', 'instagram_business_basic', 'instagram_business_manage_insights']) expect(PERMISSION_WORDS[p]).toBeTruthy();
    expect(CHECKLIST.instagram).toHaveLength(2);
    expect(CHECKLIST.facebook).toHaveLength(2);
  });
});
