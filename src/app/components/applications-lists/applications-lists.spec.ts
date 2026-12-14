import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationsLists } from './applications-lists';

describe('ApplicationsLists', () => {
  let component: ApplicationsLists;
  let fixture: ComponentFixture<ApplicationsLists>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ApplicationsLists]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ApplicationsLists);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('leaves out a missing tier and a zero payout instead of showing "— tier" and "₦0"', () => {
    expect(component.metaOf({ tier: 'Premium', platform: 'Twitter' })).toBe('Premium tier · Twitter');
    expect(component.metaOf({ tier: '—', platform: 'Twitter' })).toBe('Twitter');
    expect(component.metaOf({ tier: null, platform: '' })).toBe('');
    component.applications = [
      { id: '1', brand: 'AC', campaignTitle: 'Paid', tier: 'Standard', platform: 'Instagram', payout: 10000, status: 'pending' },
      { id: '2', brand: 'AC', campaignTitle: 'Unpriced', tier: '—', platform: 'Twitter', payout: 0, status: 'pending' },
    ];
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('₦10,000');
    expect(text).not.toContain('₦0');
    expect(text).not.toContain('— tier');
  });
});
