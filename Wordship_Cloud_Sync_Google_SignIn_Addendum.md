# Wordship — Offline-First Cloud Sync and Google Sign-In Addendum

**Version:** 1.0  
**Date:** October 14, 2026  
**Applies to:** `Wordship_Game_Design.md` / `WORDSHIP_DESIGN.md`, version 1.0, and the existing Codex handoff  
**Audience:** Codex, developer, and parent/product owner  
**Status:** Implementation specification, not a claim that synchronization has already been built

> **Codex instruction:** Read this document **together with** the original Wordship design specification. This addendum **supersedes only** the original decisions that deferred cloud accounts/synchronization, required an entirely backend-free v1, and described progress as permanently independent on each device. All original learning, arcade, accessibility, word scheduling, reward, and art rules remain in force. Implement the feature in the existing project without rebuilding unrelated gameplay.

---

## 1. Product decision and non-negotiable outcome

Wordship must work on **Windows/PC browsers, iOS, and Android**. One parent's Google account is the cloud identity for the household's initial **single child profile**. The child never needs to provide an email address, sign in before each mission, or have a Google account. The game must remain fully playable using previously cached content while offline.

**Required behavior:** If two or more devices independently play offline, their unique practice attempts, earned Build Stars, unlocked ship parts, missions, and word history must **merge**, not overwrite one another, when the apps are open and reconnect. Uploads can occur in any order. The synced final state must converge to the same result on every device.

Example:

1. PC and iPad both last synchronized with **100** lifetime Build Stars.
2. PC goes offline and earns **20** legitimate stars.
3. iPad separately goes offline and earns **15** legitimate stars.
4. PC reconnects first; iPad reconnects later, or vice versa.
5. Once both upload and download their records, **both show 135 stars**. No duplicate award, regression, or manual conflict resolution is required for *earned progression*.

**Do not** implement this with a shared `totalStars` field that each device overwrites. Do not use server timestamps alone as a conflict-resolution strategy. Firestore's ordinary last-write-wins behavior does **not** implement additive progress merging.

### 1.1 Scope for this addendum

**Include in the first sync-enabled version:**

- Parent-initiated **Continue with Google** sign-in and long-lived signed-in state on trusted devices.
- An account-picker-style Google sign-in experience in browsers that support it; actual **native platform account selection** when Wordship is packaged as an Android/iOS native app in a subsequent packaging phase.
- Offline-first local save and durable upload queue.
- Cloud synchronization of the child profile, parent-entered word lists, word priorities/introduced dates, phonics/math enablement, profile settings, practice history, Build Stars, unlocks, achievements, ship loadout selection, and maps.
- Correct, deterministic conflict behavior for parent edits, and conflict-free merging for append-only progress.
- Clear, honest save/sync status indicators and recovery from normal network errors.
- Safe import/association of existing local v1 progress into the parent cloud account.
- Automated emulator tests plus tests on real mobile browsers.

**Do not include in this addendum:** multiplayer, friends, public user profiles, leaderboards, in-app purchases, social sign-in for the child, a custom always-on server, a paid cloud file bucket, or a requirement to ship App Store / Play Store binaries immediately.

### 1.2 One critical platform distinction

**A browser PWA cannot promise the Android operating system's native Google account-picker sheet.** The web version can use the official **Google Identity Services (GIS) Sign in with Google button** and supported browser-managed **FedCM** account-chooser UI. Its precise appearance is controlled by Google and the browser; availability differs across Android Chrome, iOS Safari, and installed home-screen PWAs. Fall back to a supported Google sign-in redirect when needed.

**An actual Android-native picker** is available through **Android Credential Manager / Sign in with Google**, but requires an Android-native app wrapper (for example, Capacitor with verified native authentication integration). On native iOS, use the Google Sign-In iOS SDK's supported native/system authentication flow. Google sign-in is not a universal iOS system-account picker. Do not fabricate one.

**Priority:** Deliver robust browser/PWA sync and browser-supported Google sign-in first. Design an `AuthProviderAdapter` seam for authentic native picker integration later; never label the browser button as a native OS picker.

---

## 2. Selected architecture

| Concern | Implementation |
| --- | --- |
| Game/client | Keep TypeScript, Phaser, Vite, React and current PWA architecture. |
| Parent identity | Firebase Authentication with **Google** as the initial provider. |
| Cloud data | **Cloud Firestore (Standard edition)**; private per-parent-account paths protected by Firestore Security Rules. |
| Local authoritative game record | Existing **IndexedDB repository**, with transactions for gameplay events + reward grants + outbox markers. |
| Sync transport | Firestore JS SDK and a dedicated `SyncEngine` that exchanges immutable, ID-addressed records; use listeners or incremental queries for inbound changes. |
| Offline assets | Existing service-worker cache; cloud sync must not replace asset/audio caching. |
| Local game state | Derived from the union of locally stored and cloud-downloaded records. |
| Cross-platform SSO | GIS/FedCM + Firebase Auth in web/PWA; native platform adapter when binaries exist. |
| Free-tier deployment | Prefer Firebase **Spark** plan for Auth + Firestore, and static hosting with a correct same-origin sign-in redirect configuration. |

**Repository principle:** Gameplay never awaits the network to award a star, show a reward animation, select a word, load a previously cached mission, or persist a completed challenge. Cloud access is asynchronous and best-effort; local saving is required to succeed before the UI may say **Saved on this device**.

### 2.1 Why use an app-level outbox if Firestore already caches offline changes?

Firestore can queue offline writes, but the existing Wordship specification already requires an atomic IndexedDB record of practice and rewards. There is no transaction spanning IndexedDB and Firestore. Keep **one authoritative local ledger** and an **outbox** atomically committed in IndexedDB. The sync service then transmits those durable entries and considers them uploaded only after server acknowledgement.

You may enable Firestore's persistent browser cache to improve downloads and reduce startup latency, but **it does not replace the Wordship ledger/outbox**. Document exactly which layer owns pending mutations, so retries cannot award twice or drop an event.

- Local ledger = gameplay truth on this device, even before Google sign-in.
- Local outbox = durable cloud operations awaiting remote confirmation.
- Firestore immutable documents = shared, durable merge points.
- Materialized progress, dashboards and inventory = derived/repairable views, **not** sync authority.

No local and remote "current progress" objects may be blindly replaced with each other.

---

## 3. Identity, sign-in, and the child-friendly user flow

### 3.1 First launch / offline-first onboarding

1. Show the existing **Play** flow immediately. Account creation/sign-in is optional for playing on this device.
2. In the **Parent Area → Cloud Sync** screen, explain: “Connect your Google account to keep words, ships, and progress in sync across devices.”
3. Offer **Continue with Google**, **Not now (play on this device)**, and **Export backup**.
4. If the parent elects Google sign-in, an **internet connection is required for initial authentication**. Previously signed-in/cached devices can continue playing offline if authentication cannot be refreshed.
5. After successful authentication, link this device to the signed-in account and merge its locally earned data (after a short parent confirmation for a populated guest save).
6. On other devices, sign in using the **same parent's Google account**. Load/merge existing cloud progress automatically; do not create a separate child account.
7. Subsequent child launches go directly to the hangar. No recurrent identity challenge while the cached parent session remains usable.

A PIN / three-second parent-area hold is only an accidental-entry barrier **on a trusted household device**, not access control for cloud permissions. Firebase authorization relies on the authenticated user ID and security rules, not the PIN.

### 3.2 Google sign-in UX by platform

| Runtime | Desired Google experience | Required implementation / fallback |
| --- | --- | --- |
| PC Chrome / Edge | Familiar **Sign in with Google** button, account chooser | Official GIS button, with FedCM button flow where supported, then exchange the Google **ID token** for a Firebase credential. Firebase popup/redirect fallback if GIS is unavailable. |
| Android Chrome / installed web PWA | Browser-managed Google account chooser where available | GIS/FedCM button flow first; fallback to Google redirect. **Do not claim this is Android Credential Manager.** |
| iPhone / iPad Safari / web PWA | Google sign-in with minimal friction | GIS only where supported and tested; reliable redirect fallback with compatible Firebase Auth hosting configuration. Real-device PWA testing is mandatory. |
| Future native Android Capacitor app | **Native, system-supported Google account picker** | Native Android **Credential Manager / Google ID** integration, bridged to the **same Firebase account/UID** used by the web app. |
| Future native iOS Capacitor app | Supported Google Sign-In iOS experience | Google Sign-In iOS SDK and Firebase credential exchange; account UI is SDK/system-dependent. App Store login-policy review required. |

**Important rules:**

- Render the official GIS button through Google's library; do **not** imitate its button/account picker with invented OAuth UI. The browser owns the final chooser prompt.
- Ask only for the minimal identity fields required for sign-in. No Google Drive, Gmail, Contacts, Calendar, or other scopes.
- Use the Google **ID token**, not a Google access token, to construct a `GoogleAuthProvider.credential(...)` for Firebase when using the GIS integration.
- Do not use the deprecated `gapi.auth2` / older Google Sign-In platform library in new code.
- Provide graceful handling for popup blockers, redirect completion, expired sessions, third-party storage restrictions, cancelled sign-in, account mismatch, and unavailable Google services.
- Firebase browser redirects must follow **current third-party-storage best practices**, preferably a supported **same-origin Firebase Hosting auth domain** or another officially supported configuration. Do not assume default `firebaseapp.com` helpers work across all iOS/Safari configurations when the app is hosted elsewhere.
- If the installed PWA context cannot complete login, give an honest route to open Wordship in the supported browser and sign in; verify how account state and local storage transfer (or do not transfer) between contexts.
- Never force automatic account selection silently; a parent must initiate first connection. Supported returning-user convenience is acceptable after prior consent.

**Illustrative web implementation** (not a substitute for validating the current SDK/types and completing error handling):

```ts
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';

// On the parent Cloud Sync screen only:
// 1. Load Google's official GIS JS library over HTTPS.
// 2. google.accounts.id.initialize({
//      client_id: GOOGLE_WEB_CLIENT_ID,
//      callback: async ({ credential: googleIdToken }) => {
//        if (!googleIdToken) throw new Error('Missing Google ID token');
//        const firebaseCredential = GoogleAuthProvider.credential(googleIdToken);
//        await signInWithCredential(firebaseAuth, firebaseCredential);
//        // Then enter the account-link/merge workflow.
//      }
//    });
// 3. google.accounts.id.renderButton(container, options);
// Configure/test supported FedCM button behavior as documented by GIS.
// Provide a Firebase Google redirect fallback for unsupported cases.
```

Do not put Firebase admin credentials, Google client secrets, or privileged service-account credentials in the web bundle. Public Firebase web configuration and a public OAuth client ID are not secrets; **security rules are required regardless**.

### 3.3 Account identity and local save migration

- **Cloud owner key:** Firebase `auth.currentUser.uid` (opaque ID). Use it to select `/families/{ownerUid}/...` paths.
- **Initial player ID:** stable logical `primary` child profile within that owner's data. Future multiple child profiles must not leak or mix progress.
- **Device ID:** random stable ID generated locally and included in every event. It must survive ordinary app relaunches. If storage is wiped, a newly generated ID is fine because events are already globally unique.
- **Local guest state:** saved under an independent guest namespace until the parent authorizes cloud association.
- **First link with nonempty local save:** show a parent confirmation such as “Merge this device's progress with this Google account.” Describe approximate local/cloud stars and word counts; never silently overwrite either side.
- **Empty-cloud account:** import local data as new immutable documents.
- **Existing-cloud account:** union the two sets with ID-based deduplication and the conflict rules below.
- **Different Google account on same device:** never silently merge profile A into profile B. Preserve pending data in the correct account namespace, and offer export or an explicit parent-reviewed transfer when appropriate.
- **Sign-out while unsynced:** warn about pending local progress, retain it in its original account namespace, and allow retry after authenticating again. Signing out must not mean deleting offline progress.

Do not assume a browser tab, an installed PWA, and a later Capacitor application share IndexedDB or authentication persistence. Treat each as a **separate device installation** until verified otherwise.

---

## 4. Data model: immutable facts, mergeable edits, derived views

### 4.1 Suggested Firestore collection layout

```text
families/{ownerUid}/
  profiles/primary                       # minimal, validated metadata (no authoritative counters)
  practiceEvents/{eventId}              # append-only per attempt/answer phase
  sessionEvents/{eventId}               # append-only session completion, interruption etc.
  rewardGrants/{grantId}                # append-only 0-or-1 Build Star grant per prompt
  wordOps/{opId}                        # append-only content create/edit/archive/focus operations
  settingsOps/{opId}                    # append-only parent setting field changes
  loadoutOps/{opId}                     # append-only ship equipment selections
```

All records include `schemaVersion`, `ownerUid`, `playerId`, `deviceId`, and the appropriate immutable ID. Add `clientCreatedAt`, a monotonic `deviceSequence`, and an optional `serverReceivedAt` from a Firestore server timestamp for *upload ordering/cursoring*. Keep wire payloads small and structured. Validate both locally and in Firestore rules.

**Never store authoritative:**

```text
families/{ownerUid}/progress/currentStars = 120  // DO NOT sync this as replaceable truth
families/{ownerUid}/words/fullList = [...]       // DO NOT use one overwritten shared array
families/{ownerUid}/child/wholeSave = {...}      // DO NOT replace a whole save file
```

Derived summaries can be cached, but must be invalidatable/rebuildable from the ledger.

### 4.2 Practice events and reward grants

Use the existing Wordship practice schema. Preserve `promptId`, `sessionId`, `deviceId`, `contentId` / stable content key, `subject`, `attemptIndex`, `priorHelp`, `firstChoice`, `outcome`, `replayCount`, `inputMode`, and time fields. Do not reinterpret a missed moving object as a reading error.

- Create a **globally unique session ID** when a new mission begins, even when offline on multiple devices.
- Create a unique `promptId` scoped to that session.
- Use a deterministic `grantId = hash(playerId + '|' + sessionId + '|' + promptId)` to ensure **at most one Build Star grant per logical prompt**.
- Resolve the prompt in a single **local IndexedDB transaction** that records final practice evidence, an optional one-star reward grant, and unsynced outbox entries.
- If a prompt is assisted, its reward policy remains as in the base spec: guided player completion may grant one Build Star, but the independent learning score cannot be falsified.
- For duplicate callbacks/reloads, reusing an existing grant ID does not create a second grant.
- **Lifetime Stars = sum of `stars` over distinct valid `grantId` documents**; each grant is 0 or 1 per the underlying verified local gameplay rule.
- **Unlocked inventory/maps** are derived from lifetime-star thresholds; previously earned items never become locked due to device races.
- Practice totals/review statistics are calculated from distinct valid practice events; do not sum two duplicated precomputed totals.

Example distinct grants:

```json
{
  "schemaVersion": 1,
  "ownerUid": "<firebase-uid>",
  "playerId": "primary",
  "deviceId": "device-a",
  "sessionId": "a-unique-mission-uuid",
  "promptId": "a-unique-prompt-uuid",
  "grantId": "stable-id-derived-from-player-session-prompt",
  "stars": 1,
  "reason": "player_completed_practice",
  "clientCreatedAt": "2026-10-14T18:02:00.000Z",
  "deviceSequence": 105
}
```

**Idempotency and cloud creation:** Use globally unique Firestore IDs and make grant/event records immutable after creation. If an upload is retried and the document already exists with the **same canonical payload**, treat it as acknowledged. If a document with that ID exists with **different data**, stop that entry, retain local data, and surface a parent-visible integrity/conflict error. Never overwrite it to "fix" the error.

### 4.3 Stable word identity across devices

Word recognition history must survive changes to device, priority and display capitalization.

For cloud word identity, define a **stable canonical key** from `(locale, normalized spelling)` such as `sha256('word|en-US|class')` (or a collision-resistant equivalent). A word pasted independently on two offline devices becomes **the same logical word** after syncing. Preserve the original base-spec rules:

- Same normalized word is not duplicated by re-pasting.
- The **earliest valid introduction date** is preserved on creation unless the parent explicitly edits it later.
- `Focus this week` is an explicit operation, not an implicit resetting of word age.
- Changes in spelling that alter the learning target create a **new canonical word key**, and the old word is archived; do not transfer recognition of `plug` to `plum`.
- Archived words retain their history; reactivation does not reset them.
- Distinguish locale/pronunciation/approved phonics metadata so the wrong vowel sound is not taught automatically.

If the existing local repository already uses UUID-based word IDs, write a **migration/alias map** (`oldId -> canonicalWordKey`). Preserve all historical events and resolve their content keys through the mapping at read time. Do not destructively rewrite or delete past practice evidence. Migration must be repeatable/idempotent.

### 4.4 Word list and parent setting edits: operation log

Do not synchronize one replaceable JSON array of words or one giant `settings` object. Store individual immutable operations such as:

```json
{
  "opId": "uuid",
  "kind": "word_set_field",
  "wordKey": "stable-normalized-key",
  "field": "priority",
  "value": "Focus",
  "ownerUid": "<firebase-uid>",
  "playerId": "primary",
  "deviceId": "device-b",
  "deviceSequence": 18,
  "clientCreatedAt": "2026-10-14T18:03:10.000Z",
  "schemaVersion": 1
}
```

- **Independent operations merge:** PC adds `class`; tablet adds `rug`; both must appear. Changes to different fields on the same word also both apply.
- **Duplicate create operations converge** on the canonical word key; only one logical word appears.
- **Archive/tombstone and re-enable operations** preserve learning history. Do not use blind deletes of a word document to mean pause/archive.
- **Concurrent contradictory edits to the same field** cannot both be applied simultaneously. Preserve both operations, deterministically pick a displayed effective value using a documented per-field operation ordering, and expose a small **conflict/recent changes** view in Parent Area so the parent can review or choose a new final value.
- A safe initial deterministic ordering uses a **Hybrid Logical Clock (HLC)** or well-specified logical ordering plus `(deviceId, opId)` as tie-breakers. Test clock skew. **Do not claim this reveals the objectively later real-world action when two devices were disconnected.** For true conflicts, provide visibility and an explicit resolution operation.
- Subject toggles, math ranges, weekly-word priorities, and phonics enablement sync as **field-level operations** with the same rules.
- **Loadout edits:** Use the same model for `hull`, `wings`, `trail`, `paint`, and `weapon` slots. All parts earned on either device remain unlocked; conflicting equip choices resolve to one valid selected item per slot, with change history in the parent/debug view.
- Validate effective selections against combined unlocked inventory; an unavailable selection must never crash the hangar.

**Practical offline conflict example:** The parent marks `what` **Focus** on the PC while marking it **Rare** on an offline tablet. After reconnection there is one current priority, selected deterministically; the other edit remains recoverable in the edit history. Progress records are still fully unioned.

### 4.5 What is (and isn't) synchronized

| Data | Required merge | Notes |
| --- | --- | --- |
| Unique first-attempt and assisted reading/math/phonics evidence | **Union by event ID** | Recalculate learning insights from the merged evidence. |
| Build Stars | **Add unique valid grants** | Never LWW-counter replacement or double counting. |
| Achievements, permanent parts, maps | **Union / derive from star thresholds** | No regressions from offline play. |
| Parent-entered words | **Union by stable word key** | Preserve dates, history and edits. |
| Word priority/age/active state | **Per-field edit log** | Detect concurrent conflicts. |
| Subject settings, preferences | **Per-field edit log** | Never replace entire settings object. |
| Current ship configuration | **Per-slot edit log** | Preserve both choices in history; one effective loadout. |
| Bundled pixel art, maps, sound files | **Not stored in Firestore** | Served by existing PWA assets and cache. |
| Imported/custom recorded audio **blobs** | **Local-only in initial sync release** | Sync metadata/asset hash/status, but do not promise audio portability. Clearly show missing audio and require safe parent-approved replacement. |
| Speech generated by device TTS | **Not an audio file to sync** | Re-resolve on each device; check pronunciation. |

**Storage/cost boundary:** Do not encode audio as base64 or large blobs inside Firestore. **Cloud Storage for Firebase requires the Blaze billing plan** under Google's current rules, so optional cross-device audio-blob sync is a separate future decision. This addendum intentionally stays on Auth + Firestore's free-tier-compatible services.

---

## 5. SyncEngine algorithm and durability contract

### 5.1 Local-first write path (must be atomic)

```text
onPracticeResolved(prompt):
  validatePromptAndOutcome(prompt)
  db.indexedDbTransaction(
    appendPracticeEvidenceIfAbsent(eventId)
    appendUniqueRewardGrantIfEligible(grantId, stars=1)
    createOutboxEntriesForNewRecords()
  )
  recomputeLocalDerivedViews()
  displayLocalRewardImmediately()
  scheduleSyncWhenConnectedAndAuthenticated()
```

If the local transaction fails, do not claim the new reward is safely saved; surface a non-blocking recovery/error message. Do not let a partially saved reward count twice after retry. The mission may pause safely or preserve an in-memory unsaved staging record for retry; test power-loss/reload handling.

### 5.2 Outbound sync (app open, valid parent authentication)

```text
syncOutbound():
  require authenticated Firebase owner UID
  process bounded number of queued outbox records
  for each record:
    assert owner UID matches queue namespace
    reference = firestoreRefForImmutableDocument(record.id)
    try:
      if server document already exists:
        if canonicalPayloadEqual(serverDoc, record): markAckedLocally()
        else: quarantineAndReportCollision(); continue
      else:
        create immutable document at record.id
        WAIT for server-confirmed write (not just local SDK acknowledgement)
        markAckedLocally()
    catch transient/network error:
      leave pending; retry later with bounded exponential backoff
    catch authorization/schema rejection:
      leave recoverable; report parent-visible error, do not retry forever
```

An offline Firestore `setDoc` may be queued internally. The application must not mark an outbox item **synced** merely because `setDoc` was called or a local snapshot shows the new document; wait for an actual server-confirmed acknowledgement or a verified matching server document. Firestore writes or batches can be locally queued without server confirmation. When retrying, handle `already exists` / immutable-rules rejection by reading from the **server** and comparing canonical document content. Do not mistake a Firestore cached copy for server confirmation.

Do not trigger per-frame writes. Upload events in **small bounded chunks**, throttle network activity, and avoid unbounded Firestore listeners on huge history collections. Use an upload mutex per account/device namespace so simultaneous tabs don't upload outbox entries concurrently. Cross-tab coordination should also preserve the original game's single-active-mission policy.

### 5.3 Inbound sync

```text
syncInbound():
  require authenticated parent UID
  fetch unseen immutable documents for this owner/profile
    using pagination / server-received cursor with safe overlap
  IndexedDB transaction:
    insert each unseen record by immutable ID (no replacement)
    apply word/settings/loadout operations idempotently
    advance saved cursor only after durable local commit
  rebuild/reconcile derived projections
  update UI without interrupting current question
```

- Prefer server `serverReceivedAt` for incremental sync cursors **after** the document is committed, plus a stable document-ID tie-breaker and an overlap/dedup strategy for ties or delayed visibility.
- **Never filter incoming records solely by client timestamp.** Offline devices can have skewed clocks and can upload earlier-created records days later.
- Reconcile live snapshots carefully: `hasPendingWrites` and `fromCache` can mean the data has **not** been confirmed by the server.
- If incremental cursor state is missing, corrupted or incompatible, perform a bounded full rescan and merge safely. It may cost extra reads; correctness wins.
- Do not hold a write transaction open across awaited network calls.
- Firestore **read/write transactions are not an offline progress protocol**: web Firestore transactions fail offline. Use local IndexedDB transactions plus Firestore immutable records / batches.

### 5.4 Convergence, ordering, and session handling

- Import/merge functions must be **idempotent, associative, and commutative** for append-only progress sets: uploading A then B and B then A produces the same event/grant union.
- The device may show a provisional local view until remote records download; changes to stars/ships should update **between questions or in menus**, not abruptly alter a hitbox or reveal the answer mid-question.
- Merged word priorities and difficulty adjustments take effect at the next question or next mission according to the base game's content-change rules.
- Two simultaneous devices can play separate missions with independent globally unique session IDs. Neither overwrites the other's current mission state.
- Most recently practiced/review dates may use clock-aware ordering with conservative fallback if device clock skew is detected; **do not discard attempts because their timestamps look older**.
- Never delete or truncate older event history as part of normal synchronization. If compaction is ever added, it must retain verifiable aggregates/checkpoints and be a separate migration design.

### 5.5 Sync triggers

Run a bounded sync pass:

1. After successful parent authentication/account association.
2. At app launch when a prior parent session is available.
3. When network connectivity is restored **while the app is open**.
4. On return to foreground / `visibilitychange` when the app becomes active.
5. Soon after new durable local outbox entries are created, with debounce.
6. On manual parent **Sync now** action for troubleshooting.

Use retry with exponential backoff plus jitter, a bounded pending queue scanner, and cancellation during sign-out. `navigator.onLine` is only a hint; treat request success/failure as authoritative.

**Do not guarantee uploads while Wordship is closed or suspended.** Browser background sync support varies, particularly on iOS. A cached game must continue playing offline even if Firebase initialization/network operations fail.

---

## 6. Security, privacy, and account boundaries

### 6.1 Required Firebase setup

Codex must document the precise human setup in `docs/FIREBASE_SETUP.md`:

1. Create/identify a Firebase project and register the Wordship web app.
2. Enable **Authentication → Google** provider; configure Google web OAuth client, consent settings, and authorized app domains.
3. Create a **Cloud Firestore Standard edition** database in a suitable region; use production/locked rules, not test mode.
4. Add browser/domain configuration for GIS, OAuth callbacks, and Firebase Auth redirect handling. If using Firebase Hosting, align the actual app origin and `authDomain` for compatible redirect sign-in; test Safari/iOS.
5. Add Firebase web config to public Vite configuration and show where it is defined; add **no** private service-account secret to source control or client bundle.
6. Deploy Firestore rules and any necessary indexes; run Emulator Suite validation before production access.
7. Preserve the option to stay on the **Spark** plan. Do not enable Firebase Cloud Storage, Cloud Functions, paid authentication features, or billing without explicit parent approval.
8. Record how to verify Google sign-in using desktop and mobile browsers and how to recover if the OAuth consent screen is still in testing mode.

### 6.2 Firestore security rules

**Deny by default.** Every private document must be readable/writable only by the authenticated owner UID. Separate parent accounts must have zero ability to enumerate, read, or write one another's records. For initial private-family deployment, optionally enforce a server-side UID allowlist to keep unrelated accounts from creating data or consuming quota.

**Illustrative rules outline only** — Codex must replace the abbreviated validation with full per-collection schema/size/type/enumeration checks, run against the Firebase Emulator Suite, and not deploy these samples unreviewed:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isOwner(uid) {
      return request.auth != null && request.auth.uid == uid;
    }

    match /families/{uid}/practiceEvents/{eventId} {
      allow read: if isOwner(uid);
      allow create: if isOwner(uid)
        && request.resource.data.ownerUid == uid
        && request.resource.data.eventId == eventId
        && request.resource.data.schemaVersion == 1;
      allow update, delete: if false;
    }

    match /families/{uid}/rewardGrants/{grantId} {
      allow read: if isOwner(uid);
      allow create: if isOwner(uid)
        && request.resource.data.ownerUid == uid
        && request.resource.data.grantId == grantId
        && request.resource.data.stars == 1
        && request.resource.data.schemaVersion == 1;
      allow update, delete: if false;
    }

    // Add equally strict create-only rules for sessionEvents, wordOps,
    // settingsOps, loadoutOps and a validated profile metadata rule.
    // Keep a final default deny for every unspecified path.
  }
}
```

Further requirements:

- Enforce input size limits, allowed strings/enums, required fields, permitted field names, and authenticated owner matching.
- No rules of the form `allow read, write: if true` or "any authenticated user can write any profile".
- Never trust owner UID supplied by the browser alone; compare it to `request.auth.uid` in the path and payload.
- Event validation must prevent simple oversized/spam writes; the child-facing client is not a bank-grade anti-cheat target, but reasonable caps and limits matter.
- Keep parent-area gating distinct from actual network authorization. Sharing a logged-in parent account on a household device effectively grants that device access to that account's cloud data; communicate this in parent setup.
- No Firebase Analytics, advertising SDKs, tracking SDKs, or child personal identifiers are required. Store no diagnosis/medical label, birth date, real name, or precise location in Firestore.
- Show a brief parent-oriented privacy explanation: what is synced, who can see it, and how to export/remove it. Document a real parent-controlled deletion procedure **before public release**. For private development, a clearly described Firebase-console deletion procedure is acceptable temporarily; do not claim in-app deletion if it does not exist.
- If publishing a native iOS app, check App Store Guideline **4.8 Login Services** (an equivalent privacy-preserving login option may be required), children's privacy guidelines, and account deletion requirements. Native packaging and policy compliance are separate work, not silently "done" by a PWA build.

### 6.3 Wrong-account and profile-leak tests

- Account A's local events must never upload under account B without an explicit, parent-confirmed import.
- After sign-out or switching account, dispose/reinitialize Firestore listeners and all in-memory projections scoped to the former UID. Do not display old word lists under the new account.
- Handle offline session expiration by continuing offline with scoped local data and reporting that uploads are awaiting the parent's return to sign-in.
- A Google token from the web or future native adapter must be exchanged for a Firebase session; local identity must always be verified through Firebase Auth state, not by trusting an email address in the UI.

---

## 7. UX changes (modern parent menus, unobtrusive child UI)

### 7.1 Parent → Cloud Sync screen

Show:

- **Account:** Google display identity (in parent area only) or "Not connected".
- **Status:** `Synced`, `Saved offline · 8 changes waiting`, `Syncing...`, `Sign in to sync`, or `Sync needs attention`.
- **Last confirmed cloud sync:** timestamp and number of pending local entries.
- **Action:** `Connect Google`, `Sync now`, `Export backup`, `Sign out`.
- **Offline storage and audio notice:** word/setting/progress records sync; imported voice recordings initially remain on the device.
- **Account association prompt:** required before first merging an existing guest profile into a nonempty cloud account.
- **Conflict/history drawer:** only for contradictory parental word/settings/loadout edits, not for earned stars.

Parent messaging must not describe queued writes as cloud-backed until the server has acknowledged them.

### 7.2 Child-facing UI

Add a very small status indicator in a menu corner only, with accessible labels:

- `cloud-check` **Synced** — current local outbox empty, last inbound sync confirmed.
- `cloud-off` **Saved on this device** — offline/pending; game keeps working.
- `refresh` **Syncing** — cloud exchange underway; no gameplay interruption.
- `alert` **Parent help needed** — only for durable errors such as auth/permission failure or irreconcilable payload collision.

Do not display frightening loss warnings or interrupt a 4-minute mission for normal offline conditions. Do not put an account chooser, child's email, or parental settings link in the middle of gameplay. Once a mission is complete, new cloud-earned parts may appear in a short **New parts arrived!** reveal in the hangar.

### 7.3 Backup remains mandatory

Preserve the base specification's **word-list JSON** and **full-backup ZIP** exports. Import must maintain original immutable event/grant IDs when restoring a backup of the same profile, so restoration **cannot double-count** existing cloud rewards. A backup from a different owner account needs explicit parent confirmation and correctly scoped import, not automatic identity replacement.

Cloud sync reduces ordinary divergence; it is **not a guarantee against local storage clearing, app deletion before upload, account loss, misconfiguration, or cloud outages**.

---

## 8. Detailed acceptance tests (release blockers)

Implement deterministic unit tests and Firebase Emulator Suite integration tests. Each case must pass before declaring sync complete.

### A. Offline multi-device progress

1. **Additive convergence:** From 100 remote stars, A earns 20 offline, B earns 15 offline; A then B connects → both 135. Repeat with **B then A** → both 135.
2. **Exactly-once awards:** Repeat an event upload 1, 2 and 10 times; total stars increase exactly once. Duplicate callbacks and page refresh during award do not duplicate.
3. **Independent sessions:** Two offline devices generate different globally unique session/prompt IDs; both complete challenges; all unique grants persist.
4. **Crash durability:** Kill tab/app immediately after a locally completed question but before cloud acknowledgement. Relaunch → star and event remain; later sync succeeds.
5. **Simultaneous reconnect:** A and B reconnect at nearly the same instant, neither overrides the other's data.
6. **Long offline gap:** Device B reappears after days offline and uploads older client-timestamped events; incoming sync must not skip them.
7. **Wrong order:** Remote events download before local events upload, and vice versa; final progress identical.
8. **Local cache loss:** Clear A's browser data *after confirmed upload*, sign in anew and rebuild from cloud. Stars and words are restored. Separately verify **unuploaded** records may be unrecoverable and status is honest.

### B. Word, content and preferences

9. **Parallel word additions:** A adds `class`, B adds `rug` offline; after sync both appear once.
10. **Same word twice:** A and B both add `black`; after sync only one logical word appears, with preserved/principled introduction metadata.
11. **Different fields:** A edits word priority, B edits introduced date; both changes survive.
12. **Same field conflict:** A sets `what` Focus, B sets Rare offline; deterministic effective selection, both operations saved, parent can review/reconcile.
13. **Archive/reactivate:** Pausing/archiving a word does not erase its previously recorded attempts.
14. **Ship selection:** A equips a hull, B equips a trail offline; both persist. Conflicting hull selections produce one valid selection without losing unlocked items.
15. **Scheduler re-evaluation:** Once merged, due/new/review weighting uses all history without treating movement misses as reading mistakes.
16. **Migration:** Local v1 UUID-based word records and saved events migrate safely and idempotently; repeat migration does not double-count.
17. **Restore:** Importing the same backup twice does not duplicate grants; no one-time cloud merge loses historic word age.

### C. Sign-in, account separation and devices

18. **Web Google sign-in:** Official Google UX signs in and yields the same Firebase UID on PC and phone for the same account.
19. **PWA/platform limits:** Test Android Chrome, iPhone/iPad Safari, and installed home-screen PWA; document which shows FedCM/account chooser and which takes a redirect. No invented native picker claim.
20. **Persistent sign-in:** Parent authenticates once; ordinary child launches avoid account prompts, subject to platform/session expiration.
21. **Initial offline account:** A device with no previous sign-in can play locally. First cloud association requires internet and merges after parent confirmation.
22. **Incorrect account:** Sign in as A, switch to B; no remote A data visible or uploaded to B without an explicit merge.
23. **Security rules:** Unauthenticated reads/writes denied; A cannot read/write B's documents; updates/deletes to append-only grants/events denied; malformed or oversized writes rejected.
24. **Sign-in failure:** Network unavailable, blocked redirect/pop-up, expired credentials, or Firebase outage never destroys local progress or stops the playable cached game.
25. **Failed sync:** Permission/schema errors remain recoverable and visible in Parent Area; no infinite hot-loop write spam.
26. **Audio behavior:** Imported local recorded audio does not mysteriously appear on a new device; UI indicates missing audio, and an approved supported fallback is offered.
27. **Mission integrity:** Cloud sync never interrupts a four-minute mission, pauses the clock, changes a current answer, or makes the correct pod visually distinct.

**Physical device verification:** In addition to emulators, test at least one actual Android phone and one actual iPhone/iPad. Browser/PWA account-picker appearance, redirect completion, offline data, and relaunch behavior **cannot** be asserted from desktop mocks alone.

---

## 9. Build order for Codex

1. **Inspect the existing repo** and list current IndexedDB tables, `ProgressRepository`, saved event/grant identity rules, backup formats, and current PWA behavior. Do not discard working gameplay.
2. **Extract/verify pure merges:** Implement deterministic union/dedup/operation-replay functions with fixture tests (no Firebase required).
3. **Migrate IndexedDB:** Add schema version, durable outbox, owner/guest namespaces, device ID, alias maps, per-device logical sequence, and sync cursors. Provide rollback-safe migrations.
4. **Implement Firebase Auth and Google web UI:** Minimal scopes, GIS/FedCM when supported, verified redirect fallback; parent-only access; no auth prompts during child gameplay.
5. **Implement Firestore documents/rules:** Immutable event, grant, word-operation and setting-operation collections; schema validation; emulator tests.
6. **Implement `SyncEngine`:** Bounded, idempotent outbound upload; server-confirmed acknowledgement; paginated/incremental inbound; retries; account switching and error handling.
7. **Wire projections:** Lifetime stars/inventory, word list, learning evidence and dashboard, per-field parent settings, and hangar equip selections, all derived from merged records.
8. **Add parent Sync screen / small status indicator** and backup/restore compatibility.
9. **Run offline concurrency tests** on two emulated clients, then actual PC/Android/iOS device tests. Fix correctness before adding extras.
10. **Document deployment, costs, limits, privacy, test evidence, and unverified platforms**; publish a short feature summary for the parent.

### Required repository structure additions (adapt rather than duplicate)

```text
src/auth/
  AuthProviderAdapter.ts
  WebGoogleAuthProvider.ts
  AuthSession.ts
src/sync/
  SyncEngine.ts
  Outbox.ts
  MergeProgress.ts
  ReplayWordOps.ts
  ReplaySettingsOps.ts
  ConflictResolver.ts
  FirebaseRemoteStore.ts
  SyncStatus.ts
src/storage/
  migrations/              # add guest/account namespace + outbox migration
src/parent/
  CloudSyncSettings.tsx
firebase/
  firestore.rules
  firestore.indexes.json
docs/
  FIREBASE_SETUP.md
  SYNC_BEHAVIOR.md
  SYNC_TEST_REPORT.md
tests/
  sync/
  firebase-emulator/
```

### Required completion report

Codex must report these as separate statuses: **Implemented & tested**, **Implemented but not physically verified**, **Deferred**. It must explicitly say:

- Whether a working **browser Google sign-in** is available on each tested platform.
- Whether actual **Android Credential Manager / native iOS Google Sign-In** is present (it is **not** present merely because the PWA shows a Google button).
- Whether two-device offline progress convergence has been demonstrated in both reconnect orders.
- Whether parent word edits, ship loadouts and learning history synchronize.
- Whether all local audio assets are available on each device or require re-import.
- Whether free-tier-only deployment is preserved.

---

## 10. Design decisions to preserve from the original game

Do **not** alter these because of cloud sync:

- Four minutes of active mission time; network requests and sign-in do not run inside active gameplay.
- 1990s pixel-art sprites and colorful combat effects, with modern readable menus.
- PC WASD/mouse and mobile touch controls.
- Sight words first; basic phonics and 0–10 addition/subtraction as early subject options.
- Weekly word paste/edit UI; newer and Focus words receive more scheduled exposure.
- No punishment that erases earned parts or stars; assisted success is scored separately from independent recognition.
- Ship-building/hangar customization and visually distinct maps.
- No ads, tracking, social profiles, or story requirement.
- Preserve original offline audio and backup caveats.

---

## 11. Authoritative references (checked October 2026)

Implementation should use current official versions and retest compatibility; these links are references, not a claim that any code has been executed.

1. [Firebase: Authenticate Using Google with JavaScript](https://firebase.google.com/docs/auth/web/google-signin) — Google Auth provider, ID tokens, popup and redirect options.
2. [Google Identity Services: Sign In with Google JavaScript API](https://developers.google.com/identity/gsi/web/reference/js-reference) — supported account chooser / FedCM button parameters.
3. [Google Identity Services: Supported Browsers](https://developers.google.com/identity/siwg/supported-browsers) — platform and iOS ITP limitations.
4. [Firebase: Redirect Sign-In Best Practices](https://firebase.google.com/docs/auth/web/redirect-best-practices) — same-origin auth configuration and third-party storage restrictions.
5. [Firebase: Access Data Offline](https://firebase.google.com/docs/firestore/manage-data/enable-offline) — persistent browser cache, offline writes, and last-write-wins behavior.
6. [Firebase: Transactions and Batched Writes](https://firebase.google.com/docs/firestore/manage-data/transactions) — batched writes and why Firestore transactions fail offline.
7. [Firebase: Authentication State Persistence](https://firebase.google.com/docs/auth/web/auth-state-persistence) — parent sign-in persistence in browsers.
8. [Firebase: Cloud Firestore Pricing / Free Quota](https://firebase.google.com/docs/firestore/pricing) — Spark-compatible Firestore usage quotas and excluded billable features.
9. [Firebase: Cloud Storage Billing Requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) — Storage requires Blaze, so cloud audio files are deferred.
10. [Firebase: Google Sign-In for Android](https://firebase.google.com/docs/auth/android/google-signin) — Android Credential Manager route for actual native Android apps.
11. [Firebase: Google Sign-In for Apple Platforms](https://firebase.google.com/docs/auth/ios/google-signin) — Google Sign-In SDK and Firebase integration for actual native iOS apps.
12. [Apple: App Review Guidelines, 4.8 and 5.1](https://developer.apple.com/app-store/review/guidelines/) — native-app login, privacy, children's apps, and account deletion requirements.

---

## 12. Copy/paste task for Codex

> Read `Wordship_Cloud_Sync_Google_SignIn_Addendum.md` and the existing `Wordship_Game_Design.md` / `WORDSHIP_DESIGN.md`. Implement **offline-first Firebase Firestore synchronization of Wordship's progress and settings** so two devices can earn rewards and practice offline, reconnect in any order, and converge with no overwritten/double-counted events. Add a **parent-only Google sign-in screen** using Google's official browser account-selection UI (GIS/FedCM where supported) and a tested mobile-compatible fallback. On Android, use true OS-native Google Credential Manager only when a native app wrapper is being built; do not label a PWA Google button as native SSO. Preserve all existing game behavior, backups, and local offline play. First implement deterministic merge tests and secure Firebase Emulator rules; then integrate sign-in, outbox, sync status, and parent settings. Supply the Firebase setup instructions, real-device verification status, and an explicit report of what is or is not complete. Do not claim cross-device audio-blob sync, closed-app background upload, or native app sign-in without implementing/testing them.
