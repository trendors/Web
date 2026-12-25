import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Negotiation } from '../../../components/negotiation/negotiation';
import { CampaignService, InfluencerProfilesService } from '../../../core/api';
import { ViewPendingInfluencerMetricsComponent } from './view-pending-influencer-metrics';

@Component({ selector: 'app-negotiation', template: `{{ campaignEnded ? 'ended' : 'open' }}` })
class NegotiationStub {
  @Input() influencerName = ''; @Input() dealStatus = ''; @Input() offerAmount = 0; @Input() viewMode = '';
  @Input() campaignId = 0; @Input() campaignInfluencerId: number | null = null; @Input() influencerId = 0; @Input() campaignEnded = false;
}

describe("the brand's negotiation page", () => {
  const shown = async (campaign: () => any) => {
    const findOne = vi.fn(campaign);
    TestBed.configureTestingModule({
      imports: [ViewPendingInfluencerMetricsComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '34' })), queryParamMap: of(convertToParamMap({ campaignId: '5' })) } },
        { provide: CampaignService, useValue: { campaignControllerFindOne: findOne } },
        { provide: InfluencerProfilesService, useValue: {} },
      ],
    }).overrideComponent(ViewPendingInfluencerMetricsComponent, { remove: { imports: [Negotiation] }, add: { imports: [NegotiationStub] } });
    const f = TestBed.createComponent(ViewPendingInfluencerMetricsComponent);
    f.detectChanges();
    await f.whenStable();
    expect(findOne.mock.calls[0]).toEqual([5, 'body', false, { transferCache: false }]);
    return (f.nativeElement as HTMLElement).querySelector('app-negotiation')!.textContent;
  };

  it('tells the negotiation when the campaign has ended, so the brand is not offered an Accept the server refuses', async () => {
    expect(await shown(() => of({ data: { end_date: '2020-01-01T00:00:00Z' } }))).toBe('ended');
  });

  it('leaves a running campaign open, and one that cannot be read', async () => {
    expect(await shown(() => of({ data: { end_date: '2999-01-01T00:00:00Z' } }))).toBe('open');
    TestBed.resetTestingModule();
    expect(await shown(() => throwError(() => new Error('500')))).toBe('open');
  });
});
