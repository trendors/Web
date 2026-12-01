import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

/**
 * `audiencePendingFrom`: added audience countries count for matching only from this date (7 days after
 * the change). `location` is shown to brands but never matched on.
 */
export interface CreatorLocation { location: string | null; audienceLocations: string[]; audiencePendingFrom?: string | null }
/** The niches as last saved; `pendingFrom` is set while added ones wait 7 days to count for matching. */
export interface CreatorNiches { niches: string[]; pendingFrom: string | null }

/** The signed-in creator's content niches and location, which campaign matching reads. */
@Injectable({ providedIn: 'root' })
export class NichesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/influncer-profile/me/niches`;

  async load(): Promise<CreatorNiches> {
    const r = await firstValueFrom(this.http.get<Partial<CreatorNiches>>(this.url));
    return { niches: r?.niches ?? [], pendingFrom: r?.pendingFrom ?? null };
  }

  private readonly locationUrl = `${environment.apiUrl}/influncer-profile/me/location`;

  /** Where the creator is based and where their audience is. */
  async loadLocation(): Promise<CreatorLocation> {
    const r = await firstValueFrom(this.http.get<CreatorLocation>(this.locationUrl));
    return { location: r?.location ?? null, audienceLocations: r?.audienceLocations ?? [], audiencePendingFrom: r?.audiencePendingFrom ?? null };
  }

  async saveLocation(value: CreatorLocation): Promise<CreatorLocation> {
    const r = await firstValueFrom(this.http.put<CreatorLocation>(this.locationUrl, { location: value.location, audienceLocations: value.audienceLocations }));
    return { location: r?.location ?? null, audienceLocations: r?.audienceLocations ?? [], audiencePendingFrom: r?.audiencePendingFrom ?? null };
  }

  async save(niches: string[]): Promise<CreatorNiches> {
    const r = await firstValueFrom(this.http.put<Partial<CreatorNiches>>(this.url, { niches }));
    return { niches: r?.niches ?? [], pendingFrom: r?.pendingFrom ?? null };
  }
}
