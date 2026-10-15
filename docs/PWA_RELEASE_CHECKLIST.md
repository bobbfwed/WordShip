# PWA release checklist

## Implemented behavior

- The production Vite build emits a versioned service worker whose install step downloads every built file, including the HTML shell, generated bundles, supplied public artwork, and shipped audio recordings. A partial download does not become the active offline version.
- A newer worker waits while an older app is open. The UI must pass `canUpdate={true}` only in the hangar before enabling the explicit update action. Applying the update activates the staged cache and reloads that hangar tab. The worker does not claim other open tabs, so a mission tab is not reloaded by this update flow.
- Recent cache versions are retained to support already-open tabs that may still request an older lazy-loaded file.
- The manifest and icons support installation prompts where browsers provide them. The settings panel gives manual Add to Home Screen guidance for iOS and browser-menu guidance elsewhere.
- The app asks the browser for persistent local storage and reports the browser's response and approximate storage estimate. This is best-effort; it cannot prevent the user from clearing site data or guarantee retention on every device.

## Asset and audio status

- **Bundled assets:** the production build precache includes files emitted to `dist`, including the shipped WAV recordings. A successful first online load is required before offline use.
- **Imported recordings:** these remain in this browser's local IndexedDB profile data. They are not part of the service-worker cache or shared automatically with another device.
- **Device and remote voices:** browser/device speech voices are not bundled recordings. A local voice depends on the voice remaining installed and available in the browser; a remote voice needs a network connection. Offline-ready applies only to the bundled shell and files, not every selectable speech option.
- A missing selected recording or unavailable voice must continue to use the existing launch/readiness checks; caching does not synthesize or replace audio.

## Verification record

Run the isolated production checks with:

```powershell
npx playwright test --config=playwright.pwa.config.ts
```

Record the command and result here after running it. The production browser check covers a fresh online install, a controlled reload, and an offline app/audio fetch. It does not verify physical-device installation, eviction behavior, iOS audio interruptions, or Android back navigation.

Before release, check on real devices and record browser/model/OS:

- [ ] iPhone or iPad Safari launch and Add to Home Screen.
- [ ] iOS offline relaunch, IndexedDB data, audio resumption, and safe-area layout.
- [ ] Android Chrome install, offline relaunch, touch/back behavior, and audio resumption.
- [ ] Windows/desktop browser install prompt and offline relaunch.
- [ ] A service-worker update becomes available during a mission and remains pending until the player reaches the hangar.
- [ ] A representative older IndexedDB save migrates without losing profile data.
- [ ] Export and restore a full backup, including imported audio.

Do not mark a device/audio check complete from Playwright emulation. Do not describe the app as fully offline-ready if a selected required sound depends on an unavailable remote service or missing local recording.
