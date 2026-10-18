# Cloud sync, existing saves, and Milestone 5

Authority: `Wordship_Cloud_Sync_Google_SignIn_Addendum.md` together with the October revisions in `Wordship_Game_Design.md`. The addendum authorizes cloud accounts and a backend; it does not revert current gameplay to timed missions, rename Adventure Stars, remove Salvage, or collapse existing local child profiles.

## Interaction map

| Existing behavior | Required interaction |
| --- | --- |
| IndexedDB practice events and unique grants | Commit outbox markers in the same transaction. Gameplay never waits for Firebase. |
| Adventure Stars, Salvage, inventory version 5 | Union distinct earning records, preserve legacy and catalog part IDs, and replay explicit parent count/reset operations. Never synchronize an overwritten total. |
| Parent words and subject preferences | Canonical English word identity and aliases preserve evidence. Independent field operations merge; deterministic logical ordering resolves contradictory fields. |
| Ship builder | Synchronize individual slot selections; validate them against merged ownership. |
| Multiple local children | The initial cloud account links one selected child as `primary`. Other local guest children remain separate. |
| Full ZIP | Guest exports remain v4; cloud exports use v5 with the original immutable ledger. Restore accepts v1–v4 and preserves original event/session/prompt identity. ZIP remains the portable path for uploaded audio and profile images. |
| Recognition and spelling | Preserve separate evidence and assistance semantics; sync cannot turn a modeled/retry answer into independent success. |
| Selected device voice and uploaded audio | Voice availability/consent and bytes are device-specific. Imported recording bytes, profile images, and nicknames stay local. Missing recordings need parent replacement/review. |
| Active missions, Salvage, and parent forms | Downloaded projections wait for safe menus and the existing play lock. Current questions, outfit, hitboxes, audio and unsaved forms remain stable. |
| Milestone 5 app caching | The service worker caches shell/art/bundled recordings. It does not cache authentication responses, upload progress, or make remote voices available offline. |
| Milestone 5 updates | A waiting worker activates only from the idle hangar after a deliberate update action. |

## Identity and local storage

The existing `wordship` database remains the guest save. Connected saves use a different IndexedDB database per Firebase UID (`wordship-account-` plus the encoded UID). A stored namespace selects the last offline save; it never authorizes cloud access. Only the Firebase-authenticated matching UID can start that save's sync engine, and Firestore rules enforce the same boundary remotely.

The Parent → Cloud Sync panel first authenticates, then reviews local/cloud counts. Importing the selected guest child requires explicit confirmation. Opening an account without importing leaves guest progress intact. Switching saves remounts the application and flushes pending local timing/preference writes. Signing out retains the account's IndexedDB data and pending outbox; the guest save becomes available again. A different Google account cannot implicitly upload another account's local ledger.

Ordinary launches may continue offline in the selected account namespace even when authentication cannot refresh. Status must say saved locally or sign-in needed until server exchange succeeds. Initial Google authentication needs a network connection. Browser and installed-PWA storage/session sharing is not assumed.

## Ledger ownership and acknowledgements

Child time saves locally at one-second intervals while the app is visible. Parent-area time is excluded; entry saves the preceding child interval and exit resumes a fresh one. Local timing deltas accumulate durably in account/profile-scoped IndexedDB metadata and materialize as immutable cloud deltas around each minute or before sync, backup, projection rebuild and history reset. Existing published deltas remain immutable. A remainder counts as one pending entry; pending entries are records, not seconds. Manual sync flushes the remainder. Settings and word edits in Parent still queue and upload normally.

Online upload backlog displays changes waiting to upload. Once uploads finish, deferred downloads display that they will apply in the hangar. Transient transport failures say sync is unavailable while local saves are retained; only confirmed loss of connectivity says offline. The confirmed sync time advances only after an inbound scan completes, and does not promise that subsequently created local changes are already uploaded.

Each Firestore server read, write and page query has a 30-second client waiting deadline. Timeout or cancellation releases the sync attempt and its upload lock; a timeout displays a retryable connection message instead of leaving “Syncing” indefinitely. The underlying SDK write can still finish later. Its immutable record stays queued until a retry confirms it from the server, preventing a late response from losing or duplicating progress. Successful uploads are acknowledged individually and refresh the pending count, so a later stalled request does not obscure or discard earlier progress in the batch.

A manual or foreground sync request received while a pass is running is coalesced into one follow-up pass instead of being discarded. It retains error backoff and durable-error stops. Ordinary timing accumulation still uses minute batches; follow-ups are driven by explicit sync requests rather than every local timing tick.

IndexedDB owns durable gameplay facts and the outbox. Firestore stores immutable copies addressed by their IDs. Materialized word lists, reports and inventory can be rebuilt. Firestore SDK caching is not an alternative mutation queue: outbox entries are acknowledged only after a server-confirmed write or a server-read matching record. A same-ID, different-content record stops synchronization and preserves local evidence for parent review.

Edits use monotonic logical ordering with device/operation tie breaks; this is a convergence rule, not proof of the real-world order of disconnected edits. Initial bootstrap state has priority zero, below explicit parent edits; the device sequence and clock still advance. A fresh installation's default timezone or settings therefore cannot replace an existing explicit choice. Recent operations remain visible in the Parent panel. Choosing a new word setting or ship part creates another edit. Clock skew does not remove old learning attempts. Incoming queries use server receipt order rather than client creation timestamps.

## Offline and release boundaries

Use a production build to test the worker; the Vite development server intentionally does not install one. App-shell caching and selected-content audio readiness are separate facts. Uploaded recordings stay in IndexedDB. Device speech requires an actual device/airplane-mode test, even for a voice marked local. Storage persistence is a browser request, and ZIP exports remain necessary.

Sync runs while the app is open, on reconnect/foreground/manual request and after local writes. Closed/suspended uploads are not guaranteed. No Cloud Storage, Cloud Functions, billing plan, native wrapper, Android Credential Manager, native iOS sign-in, advertising or analytics is enabled by this implementation. Live Firebase configuration, rule deployment, real Google authentication, physical iOS/Android offline/relaunch/audio checks and parent pacing review are separate release gates; see the test report and release checklist.
