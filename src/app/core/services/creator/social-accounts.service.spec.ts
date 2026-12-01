import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SocialAccountsService } from './social-accounts.service';

describe('SocialAccountsService', () => {
  let svc: SocialAccountsService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(SocialAccountsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads the connected accounts', async () => {
    const p = svc.mine();
    http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/social-accounts/me')).flush({ data: [{ platform: 'instagram', followers: 5000 }] });
    await expect(p).resolves.toEqual([{ platform: 'instagram', followers: 5000 }]);
  });

  it('refreshes one platform and returns the updated account', async () => {
    const p = svc.refresh('twitter');
    http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/social-accounts/me/twitter/refresh')).flush({ data: { outcome: 'updated', account: { platform: 'twitter', followers: 7000 } } });
    await expect(p).resolves.toEqual({ platform: 'twitter', followers: 7000 });
  });
});
