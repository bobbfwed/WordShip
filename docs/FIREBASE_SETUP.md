# Firebase setup for Wordship

Cloud sync is optional. Without the `VITE_FIREBASE_*` values, the app initializes no Firebase client and local IndexedDB gameplay continues. Google sign-in also needs `VITE_GOOGLE_WEB_CLIENT_ID`; the Firebase web config and Google OAuth client ID are public browser configuration, not service-account secrets.

## Current family deployment: October 19, 2026

The reviewed compact word workflow and session reports are deployed at **https://wordship-91.web.app/**. The live entry is `index-czh5UyRz.js`; JavaScript, CSS and service-worker hashes match the tested production build. Hosting version: `9df8fb67962bb742`. The agent verified the production assets and deployed Hosting with the explicit `wordship-91` project ID. Installed-device checks after this publish remain separate from the preceding local Android QA checks.

The parent configured and deployed project `wordship-91` at **https://wordship-91.web.app/**, enabled Google sign-in, and reported Firestore location `nam5`. The CLI project listing and supplied browser screenshots establish the configured project and successful computer sign-in. After merging the phone ZIP and deploying the spelling-counter compatibility fix, the parent reported **zero pending computer uploads** with 16 words and 61 Adventure Stars selected. On reconnecting the Samsung phone, physical inspection also confirmed its hosted Chrome save was associated with the configured Google account and reached **zero pending uploads**, with 16 words, 366 practice events, 61 Stars and 108 Salvage. A newly earned live bidirectional/offline round trip and installed-PWA context remain unverified. See [the phone check](MOBILE_TEST_REPORT.md#october-18-hosted-phone-reconnection-and-sync).

To connect the phone, open the hosted address in Chrome, install that site's app, and launch its new icon. In Parent area → Cloud Sync, use the same Google account as the computer, review the connection and choose **Open this account's save** if the exported phone backup contains all desired progress. If the old phone copy has newer play since the export, review and merge that selected pilot instead, preserving unique earning IDs. Return to the hangar for downloaded projections. Verify words, both collection balances and outfit before removing the older installation. Keep the full ZIP backup. Nicknames, profile images, recordings and device-voice readiness need separate local setup or ZIP transfer.

The earlier `http://localhost:4178` phone preview and the hosted site have separate local saves, installation identities and update sources. Checking for updates in the localhost app does not migrate it to the hosted address. Chrome's current installation steps are in [Google's Android web-app guide](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en). After initial association, sync runs automatically while the hosted app is open, authenticated and online; closed/suspended uploads are not guaranteed. Reopen and return to the hangar after offline play to finish the exchange.

The existing family project does not need to be recreated. As of October 19, the parent authorizes the agent to deploy each completed, tested round to `wordship-91` without asking again. Git pushes remain parent-managed. For an app-only change, deploy the verified production build from PowerShell:

```powershell
npx.cmd firebase deploy --only hosting --project wordship-91
```

When the round also changes Firestore rules or indexes, run their required checks and deploy those changes together with Hosting:

```powershell
npm.cmd run mobile:build
npx.cmd firebase deploy --only "hosting,firestore:rules,firestore:indexes" --project wordship-91
```

Publish rules with Hosting whenever a fix changes validation. For a code-only change, `--only hosting` is sufficient. Apply the app update from the idle hangar; an older installed copy may still need a manual refresh for its first transition. A Git push alone does not deploy Firebase Hosting.

## Create and configure the project

1. Create a Firebase project and register a Web app. Keep the project on the Spark plan unless a parent explicitly approves a billing change. Do not enable Cloud Storage, Functions, Analytics, or advertising services for this sync slice.
2. In **Authentication → Sign-in method**, enable Google. Configure its consent screen and add the actual app host under authorized domains. Create a Google **Web application** OAuth client and add the app origin to its authorized JavaScript origins.
3. Create a Cloud Firestore **Standard edition** database. Choose a region deliberately; region selection cannot be changed after database creation. Leave production rules locked.
4. Copy `.env.example` to `.env.local` and fill in the Firebase Web app values and the Google Web OAuth client ID. Vite reads these values when the dev server/build starts. Do not place Admin SDK credentials, service-account JSON, or OAuth client secrets in `.env` or browser code.
5. Copy `.firebaserc.example` to `.firebaserc`, then replace its demo project ID with the intended Firebase project ID. The checked-in example points at a `demo-` emulator project and is not a deployment target.
6. Deploy the locked rules and indexes after reviewing the target project: `npx firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID`. Do not use Firestore test mode.

## Google browser sign-in

The Parent → Cloud Sync screen renders Google's official GIS button. GIS returns a Google ID token, which the app exchanges for Firebase Auth using `GoogleAuthProvider.credential()` and `signInWithCredential()`. The button opts into the browser's FedCM flow when supported and leaves automatic account selection disabled, so the parent explicitly chooses an account. The final chooser appearance and availability belong to Google and the browser.

The Firebase redirect fallback is allowed only when `authDomain` matches the app hostname. Set `VITE_FIREBASE_AUTH_DOMAIN` to the host serving Wordship and configure that same host's Firebase Auth handler and the OAuth redirect URI `https://APP_HOST/__/auth/handler`. Follow Firebase's [redirect sign-in guidance](https://firebase.google.com/docs/auth/web/redirect-best-practices) for non-Firebase hosting. A default `PROJECT_ID.firebaseapp.com` auth domain on a different custom app host is not treated as a compatible same-origin fallback. Local development can use GIS; test redirect on the actual HTTPS app host.

The PWA button is browser Google sign-in. It does not provide Android Credential Manager or native iOS Google Sign-In. Test desktop browsers, Android Chrome, iOS Safari, and installed PWAs on real devices before making platform availability claims. Sign-in may require network access; a signed-out or unconfigured app remains playable locally.

`firebase.json` includes static Hosting preparation for `dist`, a SPA fallback, non-cached worker/HTML responses, and immutable hashed JS/CSS. Set the actual Hosting origin as `authDomain`, authorize that origin and its `/__/auth/handler` URI, then build with the real public configuration. The established `wordship-91` project now receives automatic agent deployments after completed, tested change rounds; use an explicit project ID for every deployment. Firebase's reserved auth-helper routes must remain network-only in the service worker.

## Emulator validation

Install the pinned `firebase-tools` and `@firebase/rules-unit-testing` dependencies from the project lockfile. Install Java 21 or newer and make `java` available on `PATH`, or set `JAVA_HOME` to its directory, then run `npm run test:firebase`. The script also detects an existing portable runtime under `.tools/java21/*/bin`; the runtime provisioned in this workspace is ignored and is not included in a fresh checkout. The emulator tests exercise repository-generated records for each current sync kind as well as unauthenticated denial, owner isolation, create-only immutable records, and malformed writes.

Inbound scans read only from Firestore's server and order records by `serverReceivedAt`, then document ID. They do not filter by device clocks. A remote-store instance keeps its scan cursor in memory after a page is committed locally; a fresh instance starts with a bounded full history rescan. Preview/count scans should use a separate `FirebaseRemoteStore` configured with `{ fullScan: true }`, so they cannot advance the live engine cursor. Local IndexedDB remains the record of which pages were actually applied.

Mission compositions stay as ordered `{ subject, questions }` blocks in the local ledger. Firestore stores the reversible transport shape `{ subjects: string[], questions: number[] }` so Rules can validate enum values, matching lengths, each count, and the 100-question total within Firestore's expression budget. The remote adapter converts that shape back before local validation, immutable-content comparison, or inbound application.

The equivalent direct command, when Java 21 is already on `PATH`, is:

```powershell
$env:JAVA_HOME = (Resolve-Path '.tools/java21/jdk-21.0.12.1+1-jre').Path
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
npx firebase emulators:exec --only firestore --project demo-wordship-local "npx vitest run --config vitest.firebase.config.ts"
```

The emulator has no production credentials. It does not prove production OAuth setup or physical-device behavior.

## Privacy, exports, and deletion

Firestore stores one parent's opaque Firebase UID, a local child profile key, device-generated event and operation IDs, learning/session evidence, word and preference operations, loadout operations, and reward/collection facts. It does not need a child's name, birth date, diagnosis, precise location, or imported audio bytes. The Google account is shown only in the parent area. Anyone with the household device and its active parent session can access that account's cloud data, so sign out on shared devices.

Use the app's backup export before account removal. For this private development release, a parent can remove cloud records from **Firebase Console → Firestore Database** by deleting all documents under `families/{that Firebase UID}` and then remove that parent's Firebase Authentication user. Firestore parent-document deletion is not recursive; inspect and delete every subcollection. This is a console procedure, not an in-app delete-account feature. Keep the local backup until the parent verifies its contents. Removing cloud data does not erase local IndexedDB records or other browser backups.

Cloud Storage is intentionally unused. Imported recordings remain on the device and need a separate parent-approved recording on another device. Browser sync runs while the app is open; it does not promise a closed-app background upload. Firebase Auth and Firestore availability/quotas and current pricing should be checked before public deployment; this setup does not enable billing.

## Check current deployment values

Before a parent connects an account, confirm the Google provider is enabled, the configured app origin is authorized, Firestore is in production mode with these rules, indexes show ready, the project's Spark/billing state is understood, and no private service-account key has entered the browser bundle or repository.
