# Progression pacing and Android navigation

October 18, 2026. Three Luna agents separately implemented later-Star configuration/report changes, parent pace analysis and browser navigation. Sol reviewed and integrated their work, corrected failure paths and fixtures, and performed the physical-phone checks. No Hosting deployment or Git push was performed.

## Implemented behavior

- Adventure Star thresholds 1-7 remain 5, 15, 25, 40, 60, 80 and 110. Later gaps use base 12, +1 every 12 later ordinals, spanning 12-15; the final threshold is 608. At a hypothetical four player-completed questions/minute this illustrates 3-3.75 active minutes. It is not a measured learner rate or a guaranteed reward interval. Cosmetic costs, weapon/enemy behavior, combat durations, earning rules, evidence and reward IDs are unchanged. Existing ownership is retained.
- Parent Practice pace uses existing profile-scoped sessions/events without writes or extra telemetry. Prompt/session duplicates are resolved deterministically; independent, assisted and modeled completions and retry attempts remain distinct. Rates use ended positive-duration missions and completions from those same missions, excluding menus/Parent/pauses and incomplete timing. Zero usable completions produce no estimate. Next-reward estimates skip already-owned parts, including after count reductions. Salvage pace is explicitly not measured.
- Browser/Android Back returns child menus to hangar and pauses active learning, Flight Check and Salvage rather than silently finishing. Repeated Back preserves Resume/Finish. Transfers and pending/failed Salvage saving remain guarded. Back cancels a still-preparing mission before a delayed play lock can launch it. Forward cannot restore Parent authorization. Relaunch/reload keeps the previous hangar behavior; duplicate hangar entries are skipped so Back can reach the preceding browser page. Explicit Home/Finish retains its intentional exit behavior.

Sol's review corrected a zero-completion division by zero, mismatched rate numerator/denominator, ignored existing ownership, insufficient help/retry distinctions and stale hard-coded combat arithmetic in the report. Browser regression caught visible Flight Home incorrectly pausing and an unrequested child-route reload restoration breaking existing builder flows. Those were corrected. A separate Parent-Forward bounce needed to retain the current hangar rather than skip it. No initial failed check is counted as a pass below.

## Automated commands

- `npm.cmd test`: 261 tests passed in 35 files, including the five new pace unit cases and inexpensive audio units.
- `npm.cmd run test:firebase`: 17 tests passed in three serialized local-emulator files. This did not access production Firebase saves.
- `npm.cmd run typecheck`: passed; also included in mobile packaging.
- `node scripts/analyze-progression.mjs`: generated all 45/98 thresholds and report arithmetic from runtime/config APIs; final thresholds are 608 Stars and 2093 Salvage.
- Initial `npm.cmd run test:e2e -- tests/browser/navigation.spec.ts tests/browser/pacing-panel.spec.ts tests/browser/child-ui.spec.ts tests/browser/storage-recovery.spec.ts --output=.tools/next-round-browser`: 26 passed, four failed. Two failures caught visible Flight Home pausing; two were a Start teaching practice fixture label applied to a seven-word mission. The fixture now uses the actual Start word mission control.
- `npm.cmd run test:e2e -- tests/browser/navigation.spec.ts tests/browser/child-ui.spec.ts tests/browser/progression.spec.ts --output=.tools/next-round-reviewed`: stopped after detecting Parent-Forward and reload regressions. It was superseded after correcting both behaviors.
- `npm.cmd run test:e2e -- tests/browser/navigation.spec.ts tests/browser/child-ui.spec.ts tests/browser/progression.spec.ts tests/browser/pacing-panel.spec.ts tests/browser/storage-recovery.spec.ts --output=.tools/next-round-final`: 42 passed; two new launch-cancellation checks used the pre-click label after it changed to Preparing mission. After correcting that locator, `npm.cmd run test:e2e -- tests/browser/navigation.spec.ts --grep "Back cancels a preparing mission" --output=.tools/next-round-cancel-final` passed both. All 44 affected desktop/touch routine cases passed across completed runs, including existing ownership, failed-save, protected-answer, Salvage, layout and rollback coverage.
- `npm.cmd run test:e2e:pwa`: nine passed and three reload-count assertions failed because `framenavigated` also counts the newly supported same-document history changes. The counters now observe main-frame document navigation requests. `npm.cmd run test:e2e:pwa -- --grep "Apply update switches|confirmed while hidden|leaving App settings"` passed all three corrected cases, retaining exact one-reload/zero-reload assertions plus new-shell, worker identity, save retention and lock checks. All 12 PWA cases passed across completed runs.
- Final `npm.cmd run mobile:build`: strict typecheck, Vite production build, asset/precache integrity and ZIP packaging passed. The normal-config output is `index-BUvoJtn-.js`, identical to the phone-tested entry, with 409 production files and a 1787-KiB ZIP. Rebuilding after PWA tests removed isolated test workers/markers and restored normal Firebase configuration. Existing Firebase mixed-import and large-chunk warnings remain nonfatal.
- `git -c core.autocrlf=false diff --check`: passed; staged changes were also checked before commit. Routine browser cases exclude `@audio`; no full combined regression or audio browser suite was requested or run. No audio behavior changed.

## Physical Samsung checks

Samsung SM-S928U, Android 16, Chrome 155.0.8059.79; portrait 384 x 693 CSS pixels. A local production preview on host port 4176 served `http://localhost:4178` through a dedicated USB reverse. Chrome debugging used temporary port 9223. The original **Android QA** child was verified before any test changes; that localhost origin had no linked cloud namespace. A screen wake lock kept the QA tab awake without changing global sleep settings.

The applied production entry is `index-BUvoJtn-.js`. An older previously staged `index-DeZMkv8Q.js` activated first; checking/applying again reached the asserted current bundle. Tests were run on the current bundle, not inferred from a successful button click.

| Physical check | Result |
| --- | --- |
| Native `adb shell input keyevent 4` from Build, Collection and App | Returned to hangar. |
| Native Back twice during Flight Check | Paused, retained the flight and kept its active clock frozen. |
| Visible Home during Flight Check | Returned to hangar. |
| Native Back twice during a math question | Retained the mission; Resume and correct answer saved exactly one Star. |
| Cached reload with the app origin unreachable | Passed; another math completion saved exactly one Star. Only the dedicated 4178 reverse was removed and restored; Wi-Fi/internet and global airplane-mode settings were unchanged. |
| Parent pace and navigation | Finite report displayed at phone size, screenshot inspected, native Back returned home, Forward could not bypass the hold. QA test history is not learner throughput evidence. |
| Native Back from hangar | Reached a deliberately placed about:blank page; no personal tab was used as the test destination. |
| Family save protection | SHA-256 of the original family profile, words, evidence, grants and inventory matched before and after. Those rows remained at 16 words, 366 events, 61 Stars and 108 Salvage. Normal menu-time accounting was outside this checksum. The original family child was restored. |

Commands included local ADB `devices -l`, `forward/reverse --list`, `forward tcp:9223 localabstract:chrome_devtools_remote`, `reverse tcp:4178 tcp:4176`, Chrome VIEW launch and native Back; `node .tools/phone-connect-oct18.mjs`, `phone-round-baseline.mjs`, `phone-next-round-update.mjs`, `phone-next-round-checks.mjs`, and `phone-round-restore.mjs`. The restore helper initially encountered a detached button during the asynchronous profile remount; retrying after the selection completed restored the original child and passed the checksum. Debug forwarding and the wake lock were released; the dedicated preview reverse remains for updates.

No imported recordings, family questions, reward resets or production cloud edits were introduced by QA. These checks do not establish standalone installation, live bidirectional cloud earnings/offline convergence, new Google redirect, physical voice/pronunciation/interruption quality, iOS, storage eviction, sustained performance or actual child unlock timing. Those remain open.
