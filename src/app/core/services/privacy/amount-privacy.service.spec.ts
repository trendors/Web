import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AmountPrivacyService, HIDE_AMOUNTS_KEY } from './amount-privacy.service';
import { PrivateAmountPipe } from '../../pipes/private-amount.pipe';

@Component({ imports: [PrivateAmountPipe], changeDetection: ChangeDetectionStrategy.OnPush, template: `{{ '₦1,234,567' | privateAmount }} {{ '₦5' | privateAmount }} {{ '—' | privateAmount }}` })
class Host {}

describe('hiding amounts', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('hides every amount at the same length, on OnPush screens too, and leaves placeholders', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    expect(f.nativeElement.textContent.trim()).toBe('₦1,234,567 ₦5 —');
    TestBed.inject(AmountPrivacyService).toggle();
    await f.whenStable();
    expect(f.nativeElement.textContent.trim()).toBe('₦•••• ₦•••• —');
  });

  it('is remembered on this device', () => {
    TestBed.inject(AmountPrivacyService).toggle();
    TestBed.resetTestingModule();
    expect(TestBed.inject(AmountPrivacyService).hidden()).toBe(true);
    TestBed.inject(AmountPrivacyService).toggle();
    expect(localStorage.getItem(HIDE_AMOUNTS_KEY)).toBeNull();
  });
});
