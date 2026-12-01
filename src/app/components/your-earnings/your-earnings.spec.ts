import { provideTestDefaults } from '../../core/testing/test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import { YourEarnings } from './your-earnings';
import { ActiveProfileService } from '../../core/services/activeprofile.service';
import { WalletService } from '../../core/api';
import { provideAppMockStore } from '../../core/testing/mock-store';
import { selectCurrentUser } from '../../store/auth/sharedState/auth.selector';
import { of } from 'rxjs';

describe('YourEarnings', () => {
  let component: YourEarnings;
  let fixture: ComponentFixture<YourEarnings>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [YourEarnings],
      providers: [
        ...provideTestDefaults(),
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(YourEarnings);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('sends Withdraw to the Wallet tab of the profile page, not to a dead address', () => {
    fixture.detectChanges();
    const link = fixture.debugElement.query(By.css('.earnings__withdraw-btn')).injector.get(RouterLink);
    expect(TestBed.inject(Router).serializeUrl(link.urlTree!)).toBe('/home/profile?tab=wallet');
  });

  it('shows a brand its wallet balance and a top-up button, not earnings', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [YourEarnings],
      providers: [...provideTestDefaults(), provideAppMockStore({ selectors: [{ selector: selectCurrentUser, value: { id: 2, trendors_id: 'T2' } }] })],
    });
    TestBed.inject(ActiveProfileService).setActiveProfile('brand');
    vi.spyOn(TestBed.inject(WalletService), 'walletControllerGetUserWallet').mockReturnValue(of({ data: { balance: 340000 } }) as any);
    const f = TestBed.createComponent(YourEarnings);
    await f.componentInstance.ngOnInit();
    f.detectChanges();
    const text = (f.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Wallet');
    expect(text).toContain('340,000');
    expect(text).toContain('Top up');
    expect(text).not.toContain('Your earnings');
  });
});
