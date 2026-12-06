import { Injectable, Provider } from '@angular/core';
import { DEFAULT_SETTINGS, PlatformSettings, PlatformSettingsService } from '../services/settings/platform-settings.service';

/**
 * Platform settings for tests: fixed values and no network call (the real service asks the API, which in a
 * test run can be a local server with whatever values it happens to hold).
 */
export function provideTestSettings(values: Partial<PlatformSettings> = {}): Provider {
  @Injectable()
  class FixedSettings extends PlatformSettingsService {
    override refresh(): void {
      (this as any)._values.set({ ...DEFAULT_SETTINGS, ...values });
    }
  }
  return { provide: PlatformSettingsService, useClass: FixedSettings };
}
