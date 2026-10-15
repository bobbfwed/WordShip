# Expanded unlock integration review

Date: October 14, 2026. The root agent reviewed work from three Luna agents covering catalog/save/sync, modular art/builder, and combat/audio/maps in separate file groups. Source authority is the current root game design, cloud addendum, supplied handoff, and unlock pack. The parent's clarification authorizes increasing milestone gaps and a roughly 3–4 minute unlock pacing goal through effective play, with no time-based rewards.

## Implemented behavior and interactions

- The exact nine starters, 45 gameplay rewards and 98 cosmetic rewards retain their supplied stable IDs and queue order. Adventure Stars still come from completed learning questions; Salvage comes from destroyed ships in separate Salvage Runs. Neither track spends the other currency. New weapons provide different firing patterns and increasing combat enemy counts, health and speed without changing learning questions.
- The original seven thresholds remain on each track. Later configurable gaps grow from 30 Adventure Stars and eight Salvage. These are initial tuning values, not evidence that every child or weapon achieves the desired pacing. No unlock is guaranteed by elapsed play time.
- One builder category is visible at a time. All canonical locked options remain previewable; old Titan/decal/utility options appear for pilots who previously earned them. Hulls, wings, canopy and nozzle share a pixel grid and fixed gameplay hitbox. Primary and accent palettes save independently. The hangar, results and both Phaser scenes use the same modular composition.
- The runtime imports 264 declared PNGs and 34 combat WAVs. All 24 weapon patterns, 10 Pulse abilities, 14 three-layer maps and 20 decorative trails have runtime support. Combat receives only enemy entities; unresolved answers never enter the projectile simulator. Effects are bounded, pause with active time and clear before the next question. Supplied galleries remain reference material.
- Chrono Echo remembers the previous real weapon volley within the mission and replays it once with half-intensity visuals; an explicitly available previous Pulse can also supply the echo. This makes the fixed equipped Chrono usable without inventing a previous Nova attack. With no prior attack it gives harmless visual feedback. Chain Thunder connects at most four visible combat targets once.
- Inventory progression version 5 migrates earlier ownership and aliases without changing database schema 6, guest ZIP v4 or cloud ZIP v5. New optional component slots use existing per-slot sync operations. Full canonical inventories fit the expanded validators and Firestore rules; cloud restores preserve original immutable records. Guest/account isolation, unique reward ledgers and menu-only remote projection remain in place.
- Selected combat sounds prepare before play, respect Effects volume, stop for quiet/prompt/pause states, and share the existing gesture-unlocked audio context. Mission and Salvage preparation can be cancelled without a delayed launch or held play lock. Earned palettes remain available to both independent color channels after parents lower collection counts. PWA precaching includes the imported assets and preserves the existing safe-update and authentication-cache exclusions.

## Review corrections

Root review corrected queue ordering, fresh-save versus legacy reward migration, duplicate builder IDs, stale legacy asset paths, independent color channels and retained palette ownership, modular art in both scenes, paused projectiles, packed-target piercing limits, repeated Chain Thunder strikes, deferred beam hits, and collision snapshots across Salvage respawns. Browser and screenshot review corrected overlapping builder card rows and cropped thumbnails, and changed Salvage tests to aim at an enemy lane rather than depend on a random crossing. Focused regressions cover the meaningful edge cases.

## Commands and results

| Command | Result |
| --- | --- |
| `npm.cmd test` | 223 passed across 28 files after review fixes; includes inexpensive audio, migration, merge, backup, asset and collision tests. |
| `npm.cmd run typecheck` | Passed strict TypeScript checking. |
| `npm.cmd run build` | Passed; existing Firebase mixed-import and large-chunk warnings remain. |
| `git diff --check` | Passed; Git reports the workspace's existing LF/CRLF conversion notices. |
| `npm.cmd run test:firebase` | 12 passed across two files using the local demo Firestore emulator; no production credentials. |
| `npm.cmd run test:e2e:pwa` | Three passed on the production build: offline math/local saving, deferred updates and authentication bypass. |
| `npm.cmd run test:e2e:pwa:audio` | One passed: original narration and late combat WAV bytes plus selected modular ship/map PNGs remain fetchable offline. |
| `npm.cmd run test:e2e -- --output=test-results/expanded-verified` | 86 passed, 12 failed in 14 minutes. All 12 failures were the same progression fixture setup error: its browser callback omitted the `legacyVersion` argument. |
| `npm.cmd run test:e2e -- tests/browser/progression.spec.ts tests/browser/expansion.spec.ts --output=test-results/expanded-integration` | 26 passed in 4.1 minutes after the fixture correction and final palette/launch fixes, including all 12 previously failing progression cases on desktop and touch. |
| `npm.cmd run test:e2e:audio -- --output=test-results/expanded-audio-final` | 29 passed, one failed in 4.4 minutes. A touch spelling assertion allowed real time between clock operations to consume its 100 ms margin. |
| `npm.cmd run test:e2e:audio -- tests/browser/spelling-audio.spec.ts --output=test-results/expanded-spelling-audio` | Six passed in 44.6 seconds after explicitly pausing the test clock around Replay. The original word-hiding, rate, time-preservation and learning-evidence assertions remain. |

The final thumbnail sizing and palette persistence were additionally rechecked with four passing desktop/touch cases:

```powershell
npm.cmd run test:e2e -- tests/browser/expansion.spec.ts --grep "expanded queues|independent palette" --output=test-results/expanded-visual-final
```

The final busy-state control and cancellation check passed both desktop/touch cases. While Salvage sounds prepare, the builder and flight-check buttons remain disabled; the Parent area and learning-mission navigation can cancel preparation safely.

```powershell
npm.cmd run test:e2e -- tests/browser/expansion.spec.ts --grep "leaving during Salvage" --output=test-results/expanded-launch-final
```

The first focused expansion run passed eight of ten cases; duplicate React keys and a development reload affected the other two. An intermediate routine run was stopped after 22 cases while correcting the card-row override, random aiming assumption and Chrono's fabricated fallback. One existing landing assertion also needed enough time for the supported combat rescue path; its saved outcome assertions remain intact. The entire routine/audio suites were not repeated after their fixture corrections; the affected files and final layout/launch cases were rerun. Browser artifacts are under ignored `test-results` directories. Routine browser tests exclude `@audio`; they do not verify voice/audio behavior. The separate audio suite exercises sequencing and playback, not audible pronunciation or sound quality. No combined `test:e2e:full` run was requested.

## Remaining release checks

Physical Windows/iOS/Android installation, actual touch controls, audible voice/effects quality, offline device voices, interruptions, safe areas and device performance remain untested. Real Google authentication and cross-device Firebase behavior still require project configuration and physical-device verification; emulator and browser adapter tests do not establish those. The 3–4 minute reward target and difficulty scaling need measured parent/child play sessions, followed by configuration tuning.

The two supplied handoff/unlock folders remain local input material, outside the commits. Their necessary runtime assets and catalog copies are committed in the project's normal directories. No files accidentally extracted into the repository root are included. No push or deployment was performed.
