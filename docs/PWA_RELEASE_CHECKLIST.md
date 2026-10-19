# PWA release checklist

## Implemented behavior

- The production Vite build emits a versioned service worker whose install step downloads the HTML shell, generated bundles, supplied public artwork and shipped audio recordings. Authentication helpers and callback/query URLs bypass the cache. A partial download does not become the active offline version.
- A newer worker waits while an older app is open. The UI enables explicit updating only while idle in App settings, including save recovery. Applying the update activates the staged cache and reloads that idle tab. The worker does not claim other open tabs, so a mission tab is not reloaded by this update flow.
- The requesting page waits for the exact waiting worker to be fully activated and control that page before reloading once. The earlier message sent during `activate` cannot trigger a premature reload. A hidden page reloads on foreground return; leaving App settings cancels its pending reload and releases its lock/listeners. The shared play lock blocks updating during another tab's mission. Older open app code may still require a refresh on its first transition to this fix.
- Manual checks follow installation through download/ready/failure, with a 30-second deadline covering registration lookup and download. A failed first registration can be retried without refreshing. Late responses from timed-out checks cannot overwrite the current status. Failed precaching retains the active offline copy.
- A failed save load shows a retry screen instead of exposing an unsaved default profile. Read-only App settings remain available so a newer app can be installed when a database requires it. A failed migration rolls back; retry does not erase the save.
- Recent cache versions are retained to support already-open tabs that may still request an older lazy-loaded file.
- The manifest and icons support installation prompts where browsers provide them. The settings panel gives manual Add to Home Screen guidance for iOS and browser-menu guidance elsewhere.
- The app asks the browser for persistent local storage and reports the browser's response and approximate storage estimate. This is best-effort; it cannot prevent the user from clearing site data or guarantee retention on every device.

## Asset and audio status

Source review found the shipped artwork declares project-original grid-drawn provenance in `public/assets/art/provenance.json`; new PWA icons are reproducible original drawings from `scripts/generate-pwa-icons.mjs`. No mood-board image was added as a production asset. Firebase declares Apache-2.0 in its installed package metadata. Existing WAV manifests retain their Microsoft David Desktop synthesis provenance and required parent pronunciation review; this review does not establish audible quality or public redistribution approval.

- **Bundled assets:** the production build precache includes files emitted to `dist`, including the shipped WAV recordings. A successful first online load is required before offline use.
- **Imported recordings:** these remain in this browser's local IndexedDB profile data. They are not part of the service-worker cache or shared automatically with another device.
- **Device and remote voices:** browser/device speech voices are not bundled recordings. A local voice depends on the voice remaining installed and available in the browser; a remote voice needs a network connection. Offline-ready applies only to the bundled shell and files, not every selectable speech option.
- A missing selected recording or unavailable voice must continue to use the existing launch/readiness checks; caching does not synthesize or replace audio.
- `npm run mobile:build` now gates packaging on declared asset metadata/checksums, identical production bytes, service-worker precache coverage and absence of known test workers. See [asset verification](ASSET_VERIFICATION.md). This does not establish pronunciation, playback quality or rights.

## Verification record

The latest October 18 phone-free round passed 12 production-PWA cases across completed runs, adding slow-download, failed-precache/offline-copy retention, timeout/retry and first-registration recovery checks. Native desktop/touch Chromium checks also preserve schema-3/schema-5 saves, roll back aborted upgrades, retry without refresh, and export recording bytes. See [the save/update resilience report](LOCAL_RESILIENCE_TEST_REPORT.md). The physical-device checklist below remains open for these scenarios.

October 18 phone-free update checks use the generated production worker with a deliberately delayed activation and new-shell marker. Eight routine browser cases cover one-click reload/save retention, foreground/cancellation guards, mission locks, initial caching, offline saves and auth exclusions. See [the current verification report](SYNC_TEST_REPORT.md#october-18-follow-up-phone-free-release-work) for exact runs and integration corrections. These are isolated Chromium checks, not installation or audible tests on a phone.

The October 14 production checks ran with:

```powershell
npm.cmd run test:e2e:pwa
npm.cmd run test:e2e:pwa:audio
```

Results: **3 routine cases passed** (16.6 seconds), covering a fresh online install, controlled reload, offline math completion/local saving, deferred worker updates and authentication/callback cache exclusion. **1 audio cache case passed** (8.8 seconds), verifying bundled WAV bytes offline. These checks do not verify physical-device installation, eviction behavior, audible quality, iOS audio interruptions or Android back navigation. See `SYNC_TEST_REPORT.md` and `../IMPLEMENTATION_STATUS.md` for the integration verification record.

On October 15, a physical Samsung SM-S928U / Android 16 / Chrome 154 passed touch steering, pause/background recovery, Samsung keyboard entry/recovery and cached offline math completion with reward retention after reload. App-server connectivity was removed through the dedicated ADB reverse rule; airplane mode and remote speech were not tested. Explicit hangar updates also passed. Installation, system Back and audible interruption checks remain open. See [the mobile report](MOBILE_TEST_REPORT.md) for device details and commands.

Before release, check on real devices and record browser/model/OS:

- [x] Android Chrome native system Back returns menus, pauses active play, preserves Resume/Finish, and leaves the hangar normally on the recorded Samsung QA build; see [the follow-up](PACING_NAVIGATION_TEST_REPORT.md).
- [ ] iPhone or iPad Safari launch and Add to Home Screen.
- [ ] iOS offline relaunch, IndexedDB data, audio resumption, and safe-area layout.
- [x] Android Chrome cached offline relaunch/local save, touch steering and background recovery on the recorded Samsung device.
- [ ] Android installed-PWA installation/relaunch, system Back in standalone mode and audio resumption.
- [ ] Windows/desktop browser install prompt and offline relaunch.
- [ ] A service-worker update becomes available during a mission and remains pending until the player reaches the hangar.
- [ ] A representative older IndexedDB save migrates without losing profile data.
- [ ] Export and restore a full backup, including imported audio.

Do not mark a device/audio check complete from Playwright emulation. Do not describe the app as fully offline-ready if a selected required sound depends on an unavailable remote service or missing local recording.
