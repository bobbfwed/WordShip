# Mobile build and device checks

## Production build and isolated browser suite

The mobile archive is made from the same production PWA output used by the app:

```powershell
npm run mobile:build
npm run test:e2e:mobile
```

`mobile:build` runs the usual typecheck and Vite production build, then writes `dist/wordship-mobile.zip`. The archive contains only generated production files and can be unpacked to any static web host. It does not contain source code or `node_modules`.

The Playwright mobile suite uses its own `tests/mobile/` directory, `test-results-mobile/` output and port **4176**. Routine tests remain on 4173 and PWA tests remain on 4175. It tests touch Chromium profiles representing a small Android, an iPhone-sized viewport and a tablet. If Playwright WebKit is already installed, the suite also adds an iPhone WebKit project. It does not download optional browsers automatically.

Playwright emulates viewport, touch events, browser identity and keyboard events. The spelling test checks the app's browser input pipeline; it does not open or verify an iOS or Android on-screen keyboard.

## Android over USB

With Android Platform Tools installed and USB debugging enabled by the device owner, run the production preview and expose loopback on the device:

```powershell
npm run mobile:preview
adb reverse tcp:4176 tcp:4176
```

Then open `http://localhost:4176` in Android Chrome. `localhost` is treated as a secure context, which allows service workers and related PWA APIs. Remove the forwarding rule when finished with `adb reverse --remove tcp:4176`. See [Chrome's device port-forwarding guide](https://developer.chrome.com/docs/devtools/remote-debugging/local-server) and [secure-context requirements](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts). Opening a plain HTTP LAN address instead will not satisfy the app's secure-context/Web Locks requirement.

Official Platform Tools were downloaded locally to `.tools/android/platform-tools` during this round; a global Android SDK is unnecessary for these checks. In a fresh PowerShell session, use the local executable consistently:

```powershell
$env:ANDROID_USER_HOME = Join-Path (Get-Location) '.tools/android/android-user-home'
& '.\.tools\android\platform-tools\adb.exe' devices -l
& '.\.tools\android\platform-tools\adb.exe' reverse tcp:4176 tcp:4176
```

The initial USB enumeration returned no phone. Unlock the device, use a USB cable that supports data, choose File transfer if requested and accept the phone's debugging authorization prompt. If it remains missing, check its OEM USB driver in Windows before attempting device tests. A blank device list is not a passed hardware check. Forwarding has not yet been run in this round.

## iPhone or iPad

Safari on iOS needs a trusted HTTPS origin for service worker installation and offline PWA checks. Serve the production `dist/` directory over HTTPS using a certificate trusted by the device, then open that HTTPS address in Safari. The host and phone must be on the same trusted network. Do not use an untrusted certificate warning as an offline/PWA test result.

Add the app to the Home Screen and check both Safari and Home Screen launches. Verify safe areas with the notch/home indicator, portrait and landscape layout, actual touch dragging, the on-screen spelling keyboard, background/resume, audio interruption by an incoming call or another app, offline relaunch and IndexedDB save retention.

## Manual device record

For each device, record model, OS version, browser/version, viewport/orientation, test date, secure URL method, and pass/fail for each check. Keep actual device results separate from emulation.

- Hangar and ship builder have no horizontal overflow; visible controls have at least a 44 CSS-pixel target.
- Drag steering works without page scrolling. Tapping Replay, Help, Pause and other controls does not steer the ship.
- Backgrounding pauses play; returning does not lose the current prompt, accepted spelling letters or saved rewards.
- Spelling works with the actual system keyboard, including Backspace, punctuation and keyboard capitalization behavior. Test the device's usual keyboard (for example Gboard or the iOS keyboard) with and without suggestions: composition/replacement input is deliberately rejected and must not make ordinary single-letter typing unusable. Parent settings and editors remain usable while the keyboard is open.
- The currently reviewed voice or recording follows the selected device voice and gating rules. Check start, Replay, Help and audio interruption; record the selected voice and whether it is local or remote.
- After a successful first online load and service-worker control, turn on airplane mode, relaunch the cached production app, complete a math question and confirm its Adventure Star is stored. Repeat with a fresh browser profile to distinguish install/cache behavior from existing local data.
- Check PWA install/Home Screen behavior, storage after force-close/relaunch, and recovery after network restoration.

`docs/PWA_RELEASE_CHECKLIST.md` has the shared offline and worker-update release gates. Physical voice quality, OS keyboard behavior, audio interruptions, storage eviction and installation cannot be certified by this browser suite.
