import { CHECKLIST, CHECKLIST_INSTAGRAM_VIA_PAGE, fixFor, PERMISSION_WORDS, TRUST, TRUST_INSTAGRAM_VIA_PAGE } from './meta-guide';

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

  describe('Instagram through its Facebook Page (newer Meta apps)', () => {
    it('asks for a Page linked to the Instagram account before signing in, on Facebook', () => {
      expect(CHECKLIST_INSTAGRAM_VIA_PAGE.map((c) => c.label)).toEqual([
        'My Instagram is a Professional account (Creator or Business)',
        'My Instagram is linked to a Facebook Page I manage',
        'When Facebook asks, I will select that Page',
      ]);
      expect(TRUST_INSTAGRAM_VIA_PAGE.cannot[0]).toContain("Facebook's own page");
    });

    it('explains how to link Instagram to a Page when none of the shared Pages has one', () => {
      const fix = fixFor('instagram', 'no_instagram_on_page', undefined, 'facebook')!;
      expect(fix.title).toBe('None of your Pages has an Instagram account linked');
      expect(fix.steps.join(' ')).toContain('Edit profile');
      expect(fix.steps[fix.steps.length - 1]).toContain('connect Instagram again');
    });

    it('sends a switched-off permission back to Facebook settings, in plain words', () => {
      const fix = fixFor('instagram', 'permissions_missing', ['instagram_basic'], 'facebook')!;
      expect(fix.why).toBe('Trendors needs to see your Instagram profile and posts.');
      expect(fix.steps.join(' ')).toContain('Business integrations');
      expect(PERMISSION_WORDS['instagram_manage_insights']).toBeTruthy();
    });
  });
});
