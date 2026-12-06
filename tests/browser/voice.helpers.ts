import type { Page } from '@playwright/test';

/**
 * Make WordShip's narrator clips unavailable, as on a device that is offline
 * before they were cached, so speech falls back to the (mocked) device voice.
 * Tests of device-voice timing, rate and ownership use this.
 */
export async function withoutNarratorClips(page: Page): Promise<void> {
  await page.context().route('**/assets/voice/**', route => route.abort());
}
