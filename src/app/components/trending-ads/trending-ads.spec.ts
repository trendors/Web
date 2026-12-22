import { ComponentFixture, TestBed } from '@angular/core/testing';

import { throwError } from 'rxjs';
import { CampaignService } from '../../core/api';
import { provideRouter } from '@angular/router';

import { TrendingAds } from './trending-ads';

describe('TrendingAds', () => {
  let component: TrendingAds;
  let fixture: ComponentFixture<TrendingAds>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrendingAds],
      providers: [provideRouter([])]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TrendingAds);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('backend down: leaves the list empty, with no message', () => {
    vi.spyOn(TestBed.inject(CampaignService), 'campaignControllerFindAll').mockReturnValue(throwError(() => new Error('Http failure response')) as any);
    component.fetchCampaigns();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.trending__state')).toBeNull();
    expect(fixture.nativeElement.querySelector('.trending__item')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('View all campaigns');
  });
});
