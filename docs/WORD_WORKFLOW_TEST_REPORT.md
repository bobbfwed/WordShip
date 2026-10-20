# Parent word workflow and compact session reports

October 19, 2026. Three Luna agents implemented the default approval policy, word row component and collapsed reports in separate files. Sol reviewed each result, integrated the automatic read-through, and corrected recording controls, stale preview handling, duplicate buttons/selectors, first-word initialization timing, and backup preservation.

Whole-word device speech is approved by default, including legacy words awaiting preview. Explicit local pronunciation flags still block missions. Adding words reads only newly inserted words in paste order, preserving duplicate metadata and history. An available local English voice is saved when no saved narrator is available. Remote consent is never granted automatically. Stop, replay, profile/voice changes, navigation and backup transfers handle cancellation. Recording-only mode and phoneme clips retain real-file/approval checks. Local audio review flags remain device-specific; full ZIP backups preserve them.

Word rows expose Preview and, when needed, Approve while their settings stay closed. Clicking the word opens editing/history. Session report summaries show the child's local date/time and recorded length; expanding them reveals the existing evidence and timing breakdown.

## Physical Samsung check

Used the existing isolated Android QA child at `http://localhost:4178`, served from the production preview over USB. The hosted `wordship-91.web.app` tab was untouched. Initial checks used `index-C1yjIegU.js`; the final check repeated them on `index-czh5UyRz.js`.

- A native touch on Add saved and spoke `comet`, then `saturn`. Both real Web Speech start/end callbacks completed without errors. Repeated and already-present words were not spoken.
- Final build repetition saved/spoke `venus`, then `mercury`, with successful real start/end callbacks. Automatic setup selected **English United States**, rather than the alphabetically first Australian voice, without granting remote consent.
- New words showed Approved without individual confirmation. Their editors remained closed during direct preview and during two native taps to preview/approve an explicitly flagged word.
- A collapsed word row measured 79.24 CSS pixels; a session summary measured 62.8 pixels. No horizontal overflow was detected in the Parent scroll container.
- All available report disclosures (35 initially, 36 in the final check) started closed; tapping a summary revealed its details.
- Restored the original QA-origin child and verified the family profile/words/evidence/grants/inventory checksum was unchanged. Released the temporary screen wake lock.

This verifies real browser speech completion and touch behavior. Human pronunciation quality, real phone interruptions/offline voice, installed standalone context and iOS remain untested for this round. Earlier human confirmation of `car`/`bat` does not certify the new automatic batch reading.

## Automated checks

- `npm.cmd test -- --maxWorkers=2`: all 278 tests passed in 38 files.
- `npm.cmd run mobile:build`: TypeScript, Vite, production asset/precache verification and ZIP packaging passed. The final build is `index-czh5UyRz.js`, with 409 production files in a 1791 KiB ZIP. Existing Firebase dynamic-import and large-chunk warnings remain advisory.
- `npm.cmd run test:e2e:audio`: 49 of 50 cases passed in the full dedicated suite. One touch recording case failed during trace cleanup with `ENOENT` because the initial parallel routine run reused its artifact directory. Its application assertions had completed. The isolated rerun and final word suites are recorded below.
- `npm.cmd run test:e2e:audio -- word-approval.spec.ts word-import-audio.spec.ts`: all 22 final desktop/touch cases passed, covering default approval, collapsed two-click review, voice/consent changes invalidating previews, exact new-word ordering/deduplication, stopping/leaving, remote consent, locale preference and replaying saved pronunciation edits.
- `npm.cmd run test:e2e:audio -- mission.spec.ts --grep "recorded teaching and Replay"`: both desktop and touch cases passed in isolation. Together with the completed full run and final word cases, all 52 distinct current audio cases passed across completed runs.
- `npm.cmd run test:e2e -- --config=.tools/playwright.parent-round.config.ts session-overviews.spec.ts parent-navigation.spec.ts backups.spec.ts mixed-readiness.spec.ts parent-time.spec.ts mission.spec.ts --grep "session reports|Parent toolbar|persistent Parent Back|word-list|full ZIP|invalid archive|blocked Words|reviewed Words|Parent editing|parent review evidence|parent hold"`: all 22 directly affected desktop/touch cases passed. The temporary config copies the standard routine configuration onto port 4174 with a separate output directory. An older recording test now explicitly selects recording-only mode after Add, since Add intentionally selects a local narrator.

Earlier focused runs exposed and corrected first-word initialization timing and stale selectors. Routine browser cases do not certify audible speech; the dedicated audio suite separately exercises speech/recording APIs. Human listening remains a separate check.

Subsequent October 19 deployment: the parent authorized automatic deployments after completed, tested rounds. `npm.cmd run verify:assets -- --dist` passed, then `npx.cmd firebase deploy --only hosting --project wordship-91` succeeded (Hosting version `9df8fb67962bb742`). HTTP verification returned 200 and confirmed that the live HTML references `index-czh5UyRz.js` and `index-DcIf00cW.css`; JavaScript, CSS and service-worker SHA-256 hashes match the tested local build. Existing clients receive this release through the normal app update flow. This publish did not change Firestore rules/indexes or perform a Git push. Live installed-device behavior has not been rechecked after deployment.
