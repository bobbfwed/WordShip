# Word review, Mixed missions and portrait layout

## October 19: actual phone words car and bat

The parent still could not preview or approve newly added words on the attached phone. Inspection of the active hosted-origin page confirmed it already loaded `index-BP9ihnuK.js`; an older build was not the cause. The selected cloud child's device voice was empty (**Use approved recordings**), while `car` and `bat` both had no recording and still needed pronunciation review. This combination correctly disabled speech preview and approval, but the one-time device-voice setup had not been completed.

Through the existing **Whole-word device voice → Save word voice** controls, selected the phone's available local **English United States** voice. Remote-speech consent remained off. Native touch then played both words with real speech start/end callbacks and no errors; both approval buttons became enabled. The parent confirmed, “Both were clear; I’ll approve them on the phone.” A subsequent read observed the parent's approval of `bat`. No approval was clicked by the agent.

Actual commands ran via the temporary USB DevTools forward on 9223:

- `node .tools/phone-word-targets-oct19.mjs`: confirmed the current build, recording-only selection and disabled controls for both words.
- `node .tools/phone-words-baseline-oct19.mjs`: read the selected account's local save and available voices; saved an ignored diagnostic baseline.
- `node .tools/phone-word-voice-fix-oct19.mjs`: saved the local voice through the application, completed both previews and confirmed enabled approval controls. Before/after checksums of words, events, grants and inventory matched before the parent's own approvals.
- `node .tools/phone-word-final-oct19.mjs`: confirmed the saved narrator, enabled voice previews for all 22 word rows, the parent's `bat` approval, and unchanged totals of 368 practice events, 62 grants, 62 Adventure Stars and 108 Salvage. Released the temporary screen wake lock; removed the USB forward afterward.

No application code, deployment, word content or earning records were changed. The completed round changes documentation only, so no unit/browser/build suite was rerun. Pronunciation approval remains the parent's decision after listening to each word. Other words' audible quality, real interruptions, offline voice availability and live cross-device convergence were not checked by this follow-up. Device voice preferences remain local to the selected child on this device.

## October 18 implementation and regression checks

October 18, 2026. Three Luna agents handled word audio, mission readiness and layout in separate files. Sol reviewed the integration, requested corrections and verified the resulting workflows.

## Findings and changes

New weekly words have no bundled recording. Device speech therefore needs an available selected voice, saved settings and a completed preview before approval. The old workflow separated voice setup from word review and left disabled controls with little explanation. A voice selected in an unsaved Parent draft could also disagree with the saved voice used by preview.

Parent → Your words now has a shared **Whole-word device voice** selector and **Save word voice** action immediately above the word rows. It saves only the selected child's voice and remote-speech consent. Other unsaved Parent settings remain available to save separately. Each row explains unavailable/unsaved voices and offers a Voice settings shortcut. Existing Device and pilot settings controls remain available. No voice fallback or remote consent is applied automatically.

Each row owns its preview player. Approval requires a completed preview of the current word, source, voice and consent. Editing these, changing voice availability, closing the row or leaving Parent cancels stale previews. Uploaded-recording approval atomically checks that the current recording is the one previewed; replacing it or supplying empty bytes cannot approve another clip. Upload refreshes retain the original child's identity.

Shared readiness checks now supply both preflight and a visible **Mission readiness on this device** Parent panel. They distinguish unreviewed words, unavailable voices, remote consent, muted narration, recording/cue requirements and disabled Math operations. Previously approved words are not listed as needing renewed approval solely because a voice is missing or lacks consent. Mixed retains selected subjects and ordered blocks. Missing audio continues to block launch; continuing with ready subjects requires an explicit choice. Child warnings stay compact and Parent still requires its three-second hold. Sounds still requires actual approved phoneme recordings.

AppFrame centers the entire application in an approximately 9:16 portrait frame at ordinary window sizes. Responsive breakpoints and component sizing use that frame, including on wide desktops. Child menus, builder and gameplay fit inside it; Parent has its own scroller and a pinned Back toolbar. Visual-viewport updates apply throughout the app, including when the keyboard opens. Width remains stable while the keyboard shortens the frame. Sol also corrected the reward-star animation to use mission-relative coordinates inside the centered frame.

## Commands and verification

- `npm.cmd run typecheck`: passed.
- `npm.cmd test -- src/audio/words.test.ts`: 9 passed.
- `npm.cmd test -- src/storage/repository.test.ts`: 13 passed.
- `npm.cmd test -- src/learning/readiness.test.ts src/audio/words.test.ts --maxWorkers=2`: 13 passed after separating word-review requirements from device-voice availability.
- `npm.cmd test -- --maxWorkers=2`: all 267 tests passed in 36 files. Earlier unrestricted runs exposed a readiness-message assertion that needed updating, then two existing five-second test timeouts under concurrent browser/build load. The final run limits worker contention without changing production behavior or unit-test deadlines.
- `npm.cmd run test:e2e -- tests/browser/portrait-frame.spec.ts tests/browser/mixed-readiness.spec.ts`: initial run passed 6 of 8; two expectations still used the earlier voice-warning wording. Those were corrected and are included in the routine suite below.
- `npm.cmd run test:e2e:audio`: 28 of 38 passed initially. Eight new test cases had an ambiguous status-text selector; two existing recorded-teaching cases needed to allow time for combat plus the following recorded instruction. Selectors and that wait were corrected.
- `npm.cmd run test:e2e:audio -- --last-failed`: all 10 remaining cases passed. All 38 audio cases therefore passed across the completed runs, including real WAV playback, speech ownership/rates, consent, and new-word preview/approval with deterministic voice fixtures. Browser fixtures do not establish audible pronunciation quality.
- `npm.cmd run test:e2e:audio -- tests/browser/word-approval.spec.ts`: all 8 final-source desktop/touch cases passed after the last readiness refinement.
- `npm.cmd run test:e2e`: 179 of 188 routine cases passed initially. Six damage/star cases exposed nondeterministic test timing around precision capture and the brief star overlay; two cases expected the replaced Sounds-warning text; one touch Flight Check focus case failed during development and passed unchanged on rerun. Star geometry is now observed when the overlay appears, precision commands avoid racing moving hitboxes, and fake-clock advancement explicitly drives capture frames. The test still checks actual enemy damage, shake preferences and frame-relative star coordinates.
- `npm.cmd run test:e2e -- --last-failed`: all 9 remaining routine cases passed. All 188 routine desktop/touch cases passed across the completed runs. This suite excludes `@audio` and does not verify voice behavior.
- `npm.cmd run test:e2e -- tests/browser/mixed-readiness.spec.ts`: all 4 final-source cases passed after the last readiness refinement.
- Supplemental damage debugging used `npm.cmd run test:e2e -- --config .tools/playwright-review.config.ts tests/browser/damage.spec.ts` against the already-running server: 4 passed and 2 failed with an expired clock target and initial loading deadline. Two subsequent runs selecting desktop `--grep "respects enabled"` first exposed a moving-hitbox race, then passed after the final deterministic command/frame handling. The temporary config/output stayed in ignored `.tools`; the final nine-case rerun used the regular checked-in configuration.
- `npm.cmd run mobile:build`: passed typecheck, Vite build, strict production asset/precache verification and ZIP packaging. Final production entry is `index-BP9ihnuK.js`; ZIP contains 409 files, 1789 KiB. Existing Firebase import/chunk-size warnings remain. Asset checks cover metadata and bytes, not pronunciation quality.

No `test:e2e:full`, live Firebase deployment, push or production-cloud write was performed.

## Connected Android checks

Samsung SM-S928U, Android 16, Chrome 155.0.8059.79. Testing used the separate Android QA child at `http://localhost:4178`, connected by USB to the local production preview on port 4176. The QA origin has no cloud association. Entry `index-U4FMJEFs.js` loaded through the app's update flow. Final build `index-BP9ihnuK.js` additionally separates the already-approved-word diagnostic and removes a duplicate CSS declaration; those final changes have unit/browser verification rather than another physical-device run. A temporary per-tab screen wake lock kept the device awake.

Native touch opened Parent, added new QA words and completed preview/approval using the device's local **English United States** voice. Actual speech start/end callbacks completed without an error. A new approved word, `planet`, remained approved after reload. Words + Math then launched with its two saved blocks, and a native touch capture advanced from Words through combat into Math. The QA fixture initially had narration volume zero from an earlier offline Math test: readiness correctly identified that blocker, and changing the narration slider and saving Parent settings made Words ready.

Builder checks covered Hull, Weapon, Map and Accent categories. The 384 × 693 CSS viewport used a 384 × 682.67 frame. With the real Samsung keyboard open, visual height fell to 382.93 CSS pixels; frame and Back toolbar remained within the visible region and the document did not scroll. Sol inspected both browser screenshots and a native Android screenshot including the keyboard; the native screenshot confirmed the pinned toolbar, which CDP's screenshot crop did not represent faithfully.

The initial QA helper confused phoneme rows with word rows and then matched a nested practice summary. Those selectors were corrected before completing the checks. A later QA-profile switch rerendered its Back control; the restore helper was made tolerant of an already-open Parent view. These were automation failures, not changes to family data.

The original family child was restored and the wake lock released. Before/after checksums of its profile, words, practice evidence, grants and inventory matched, preserving its 16 words, 366 practice events, 61 Adventure Stars and 108 Salvage. QA activity and test words remain confined to the separate QA child. Temporary USB forwards and the preview server were removed afterward. Hosted and installed copies were not deployed or replaced by this local USB check.

Human review of pronunciation quality, real audio interruptions, offline voice availability, installed-PWA/iOS behavior and a new live two-device cloud round trip remain open. This round does not establish those release gates.
