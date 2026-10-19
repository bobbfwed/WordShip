# Mobile build and device checks

## Production build and isolated browser suite

The mobile archive is made from the same production PWA output used by the app:

```powershell
npm run mobile:build
npm run test:e2e:mobile
```

`mobile:build` runs typecheck, the Vite production build and asset/precache integrity verification, then writes `dist/wordship-mobile.zip`. The archive contains only generated production files and can be unpacked to any static web host. It does not contain source code or `node_modules`.

The Playwright mobile suite uses its own `tests/mobile/` directory, `test-results-mobile/` output and port **4176**. Routine tests remain on 4173 and PWA tests remain on 4175. It tests touch Chromium profiles representing a small Android, an iPhone-sized viewport and a tablet. If Playwright WebKit is already installed, the suite also adds an iPhone WebKit project. It does not download optional browsers automatically.

Playwright emulates viewport, touch events, browser identity and keyboard events. The spelling test checks the app's browser input pipeline; it does not open or verify an iOS or Android on-screen keyboard.

## Android over USB

The child hangar is a single screen with the ship above large **Play** and **Build** buttons. **Activities** contains Flight check and Salvage Run; **Collection** contains both reward tracks. Use the top-right sound control for page reading, gear → **App** for install/update status, and hold **Parent area** for three seconds. Parent voice, sample and nickname controls are in **Parent area → Device and pilot settings → Device voice, sample and app settings**. The fixed **Back to hangar** toolbar appears above Cloud Sync and remains visible while scrolling. Mixed preflight has visible **Include Words/Sounds/Math/Spelling** checkboxes and an **All** reset. The Builder has 11 icon categories with unlocked/total counts and a swipeable horizontal parts carousel. Check both swipe directions, last-part reachability, that browsing does not equip, and that category changes reveal the equipped part. Keyboard focus must also reach parts. The entire app uses a centered portrait frame on desktop/tablet/phone. Child pages should fit without page scrolling; Parent content scrolls inside the frame. For new words, use Parent → Your words → Whole-word device voice → Save word voice, then preview/approve each word. Mission readiness on this device lists remaining blockers.

Use the repository-local Android Platform Tools and the dedicated production preview. Keep any pre-existing ADB forwards intact; inspect them before adding the QA ports:

```powershell
npm run mobile:preview
$env:ANDROID_USER_HOME = Join-Path (Get-Location) '.tools/android/android-user-home'
$adb = Join-Path (Get-Location) '.tools/android/platform-tools/adb.exe'
& $adb devices -l
& $adb reverse --list
& $adb forward --list
& $adb reverse tcp:4178 tcp:4176
& $adb forward tcp:9223 localabstract:chrome_devtools_remote
```

Open `http://localhost:4178` in a dedicated Android Chrome test tab. Device port 4178 forwards to the host's preview at 4176; port 9223 exposes Chrome DevTools Protocol for inspection. `localhost` is a secure context, allowing service workers and Web Locks. Create a new **Android QA** child through the app's parent area and verify it is selected before changing settings or playing test missions. Attach DevTools only to the test tab; leave existing personal tabs and profiles alone. See [Chrome's device port-forwarding guide](https://developer.chrome.com/docs/devtools/remote-debugging/local-server) and [secure-context requirements](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts). A plain HTTP LAN address does not satisfy the app's secure-context requirement.

Official Platform Tools 37.0.1 were downloaded locally to `.tools/android/platform-tools`; `ANDROID_USER_HOME` is scoped to `.tools/android/android-user-home`. A global Android SDK is unnecessary for these checks. When DevTools inspection is finished, remove its forward:

```powershell
& $adb forward --remove tcp:9223
```

Keep the `tcp:4178` reverse while an installed app needs to reach this computer's preview for update checks. Remove that reverse only when the user no longer needs preview updates:

```powershell
& $adb reverse --remove tcp:4178
```

## Android device evidence

The October 18 pacing/navigation follow-up also passed native Android Back in child menus, pause/retention during flight and learning, repeated Back, explicit Home, cached math saving with the QA origin unreachable, and Parent pace/entry guards. These checks used the isolated localhost QA child and preserved a checksum of the original family save. They are separate from installed-PWA, airplane-mode, physical audio and live cloud earning tests; see [the round report](PACING_NAVIGATION_TEST_REPORT.md).

On October 15, 2026, physical QA used a Samsung SM-S928U running Android 16 (SDK 36), Chrome 154.0.8037.126 and Samsung HoneyBoard. The portrait CSS viewport was 384 × 693 at DPR 2.8125; with the keyboard open, the visual viewport height was 382.933 CSS pixels. The isolated QA page used `localhost:4178` forwarded to the host's production preview on 4176, with DevTools on 9223.

Passed on that device: native `r`, `ru`, then `rug` entry; wrong-letter recovery and Backspace; retained spelling letters and a frozen timer while backgrounded; visible keyboard controls; touch steering and pause; no builder overflow; an explicit app update applied from the hangar; and cached offline relaunch with a saved math reward. See [MOBILE_TEST_REPORT.md](MOBILE_TEST_REPORT.md) for the complete command and suite record.

The follow-up phone playtest also passed **Play mission → Mixed → Choose what to practice** with multiple subjects, touch-sized checklist rows (44 pixels in the compact UI) and the correct saved question order. Steering passed both with contact held through collection and with a new contact begun during answer feedback. A later phone check verified the Parent hold and all 11 Builder category buttons; screenshot review led to a ship-preview correction. The final phone rerun passed Parent entry without selected text, all 11 category pages and the child menu bounds at 384 × 693. Earlier update verification used the then-current hangar UI; in the current UI, check and apply updates from gear → **App** while idle. Include both steering contact flows when checking other devices; movement during saving/feedback must not accumulate into a jump when combat opens.

## iPhone or iPad

Safari on iOS needs a trusted HTTPS origin for service worker installation and offline PWA checks. Serve the production `dist/` directory over HTTPS using a certificate trusted by the device, then open that HTTPS address in Safari. The host and phone must be on the same trusted network. Do not use an untrusted certificate warning as an offline/PWA test result.

Add the app to the Home Screen and check both Safari and Home Screen launches. Verify safe areas with the notch/home indicator, portrait and landscape layout, actual touch dragging, the on-screen spelling keyboard, background/resume, audio interruption by an incoming call or another app, offline relaunch and IndexedDB save retention.

## Manual device record

For each device, record model, OS version, browser/version, viewport/orientation, test date, secure URL method, and pass/fail for each check. Keep actual device results separate from emulation.

- Hangar and ship builder have no horizontal overflow; child menus fit without page scrolling; visible controls have at least a 44 CSS-pixel target. Reach installation/update status through gear → **App**, then check/apply updates while idle.
- Drag steering works without page scrolling. Tapping Replay, Help, Pause and other controls does not steer the ship.
- Backgrounding pauses play; returning does not lose the current prompt, accepted spelling letters or saved rewards.
- Spelling works with the actual system keyboard, including Backspace, punctuation and capitalization. Incremental composition accepts only one additional supported character per update; duplicate commits add no credit. Bulk paste and multi-character replacement are rejected. Check wrong-letter recovery and Backspace. Parent settings and editors remain usable while the keyboard is open.
- The currently reviewed voice or recording follows the selected device voice and gating rules. Check start, Replay, Help and audio interruption; record the selected voice and whether it is local or remote.
- After a successful first online load and service-worker control, turn on airplane mode, relaunch the cached production app, complete a math question and confirm its Adventure Star is stored. Repeat with a fresh browser profile to distinguish install/cache behavior from existing local data.
- Check PWA install/Home Screen behavior, storage after force-close/relaunch, and recovery after network restoration.

`docs/PWA_RELEASE_CHECKLIST.md` has the shared offline and worker-update release gates. The Android evidence above covers the named device and checks only. Physical voice quality, audio interruptions, storage eviction, iOS behavior and Home Screen installation still require their own device checks.
