# Wordship: Arcade Learning
## Game design and Codex implementation specification

Version: 1.0 | Prepared: October 10, 2026 | Status: Design handoff, not an implemented game

**Parent navigation revision (October 31, 2026):** A short tap on the mobile Parent icon reveals a padlock immediately below it; choosing it opens the existing lock's PIN setup directly. Holding Parent for three seconds retains gated Parent entry. Setup pauses active play and returns to the same child screen when cancelled or activated. If already locked, the shortcut opens unlock/recovery instead. Retain confirmation, unlimited retries, expiry, device-local storage and the Android pinning boundary.

Parent starts as eight collapsed section headers: Words, Missions, Controls and sound, Profiles and reports, Letter sounds, Device and pilot settings, Cloud sync, and Backups and transfer. All headers fit on one portrait overview, using two columns where needed. Open one section at a time; its header stays reachable while scrolling its contents, allowing a quick return to the overview. Closing/switching sections retains drafts, review state and transfer progress. Switching child retains the selected section while loading that child's data. Keep transfer/save navigation guards and one shared Save parent settings action. Device settings must not require a second identically named disclosure.

**Parent combat and mobile lock revision (October 31, 2026):** After the final question, extend combat to approximately 45–60 seconds for effective play. Renew ordinary enemies for 35 active seconds, then introduce a larger boss with visible health and durability scaled by weapon tier. Automatic landing waits for its defeat and at least ten active seconds of safe collection afterward, with a 45-second minimum finale. A slower victory may take longer; pauses, backgrounding and rescue do not consume this battle/collection budget. Preserve the explicit Finish now escape. Ordinary post-answer combat retains its existing 4–9-second progression and spelling bonus. Kills drop visible gold, pulsing Salvage; steer close to collect, then animate it to the top counter. Award only collected pieces through the idempotent Salvage ledger, including mission combat; shooting still grants no learning credit. Provide a stronger pickup magnet during the safe finale sweep. Reduced effects suppress pulsing/motion intensity.

On mobile, Parent can set and confirm a four-digit play lock. It gates Parent and App settings, offers unlimited PIN attempts and an algebra recovery question, survives reload, and releases after one wall-clock hour including background/sleep time. It is device-local and is not synchronized or backed up. Opening recovery pauses active play. The parent explicitly chose this web-app lock plus Android screen-pinning instructions: a web app cannot disable Home, app switching or closing Chrome. Android pinning uses the phone's own security and must be ended separately; neither the game's recovery question nor its one-hour expiry releases OS pinning. Optional fullscreen is never required for play. These requirements supersede earlier no-boss, decorative-only scrap and between-mission-only Salvage restrictions below.

**Parent word workflow and report revision (October 19, 2026):** Whole-word device speech is approved by default, including existing words that previously awaited preview. Clicking **Add previewed words** saves only new entries and automatically reads those new words in order; duplicates keep their dates/history and are not read again. With no available saved narrator, select and save an available local English voice on that child/device. Never grant remote voice consent automatically. Show the current word, Stop reading, completion/interruption feedback, and an explicit replay action; leaving Parent, changing child/voice or beginning a backup transfer stops the read-through. Each word listing has an immediate Preview action; explicitly flagged pronunciations can be previewed and approved in two clicks without opening settings. Clicking the word opens its editing/history section. A parent may flag a problem pronunciation locally; full ZIP preserves the flag, while device audio-review flags are not portable cloud settings. Actual voice availability, remote consent and approved nonempty recordings in recording-only mode remain required. Sounds/phoneme recording approval is unchanged. These requirements supersede older mandatory per-word TTS approval text below. Play sessions and learning missions begin as compact date, time and length rows in the child's timezone; clicking a row reveals the existing timing and evidence details.

**Cloud timing revision (October 18, 2026):** Exclude the Parent area from child play-session time and timing records. Entering Parent saves the preceding child interval; leaving starts a fresh interval without charging Parent time. Keep frequent local timing saves for crash recovery, but accumulate timing durably in IndexedDB and publish immutable cloud deltas in roughly one-minute batches, also flushing at synchronization/export/reset boundaries. Preserve exact totals, existing immutable records, offline/restart durability, account/profile isolation and backup identity. Parent word/settings edits still synchronize. Online queued changes must not be labeled offline; distinguish pending uploads, downloads deferred until the hangar, transient connection failure and confirmed offline state.

**Combat pacing revision (October 18, 2026):** Add one second to every post-answer combat tier so correct answers earn a longer arcade reward, especially early in a play session. The ordinary curve is now 4, 5, 6, 7, 8 and 9 seconds as completed missions advance the existing session tiers; the standalone default is four seconds. Preserve spelling's two-second transition bonus on top, giving 6–11 seconds. Pauses still stop active combat time. Keep existing question completion, session advancement/reset and reward earning rules; the change does not extend ability effects or the untimed Salvage Run.

**Portrait/audio revision (October 18, 2026; implemented, release checks remain):** The parent reports that pronunciation previews and approvals do not work for newly added words, Mixed missions cannot be played and only Math appears to work, and several desktop pages become unusable at wide aspect ratios. Restore the whole-word preview/approval and ready Mixed-launch workflows. Investigate whether their failures share an audio-readiness cause; do not assume that relationship, bypass required approvals/audio checks, or silently substitute Math for the selected subjects. Missing requirements must have actionable parent-facing explanations. Constrain the entire application, including child menus, builder, gameplay and Parent area, to a centered approximately phone-shaped portrait frame on PC, tablet and phone, using the existing 720 x 1280 design as a starting point. Keep the experience consistent across devices without shrinking text or touch targets below usable sizes. Child screens still fit without page scrolling; Parent content may scroll within the portrait frame. Preserve safe areas and keyboard resizing. These requirements supersede layouts that stretch the application across a wide desktop display; they do not require locking the device orientation.

**Phone UI refinement (October 18, 2026):** In Build ship, replace Next/Prev part paging with a swipeable carousel within the same screen. Keep one component category active and show its unlocked count alongside the total, both on category controls and in the active category heading. Preserve locked previews, immediate equipping/saving, keyboard access and the single-screen child layout. Settings uses a centered, recognizable cog; Build uses a coherent tool symbol. Parent entry must immediately show an obvious Back to hangar control that remains reachable while scrolling and retains the save-transfer navigation guard. These requirements supersede part-pagination wording below; other large collections can still use compact menus and pagination.

**Child interface revision (October 15, 2026):** Design the child interface for a beginning reader. Start directly in an animated ship hangar with Play and Build as the dominant actions. Use recognizable symbols and short labels; move setup prose, voice/profile settings and reports into the parent area, and secondary activities into compact menus. Every child screen, including preflight, results, flight, collection and ship building, must fit one viewport without scrolling; browse large part/reward collections with menus and pagination. Keep learning words/numbers readable and retain required audio, assistance, unlock previews and accessibility labels. Parent and audio controls remain secondary at the top/right. The three-second parent hold must suppress native text selection and touch callouts, visibly indicate hold progress, and cancel on release, movement or interruption. The parent area may scroll. Respect reduced motion, maintain at least 44 CSS-pixel touch targets and avoid strobes.

**Mobile playtest revision (October 15, 2026):** After Play mission, Mixed must let the player select multiple subject types for that launch. Respect parent-enabled subjects, approved content and the parent's ordered question blocks; show the resulting question count and order. Keep individual subject launch options. A finger held on the flight area across correct collection, saving and feedback must continue steering when combat becomes available, without lifting and touching again. A touch begun during that transition must also work once input resumes. Ignore movement while input is gated, avoid a jump from accumulated movement, and clear held touches on release, cancellation, actual pause or focus loss. Menu controls must not steer the ship.

**Expanded unlock revision (October 14, 2026):** Integrate the supplied unlock pack's stable IDs and exact ordered queues: 45 Adventure Star rewards (24 total weapons, 14 maps and 10 rechargeable Pulse abilities including starters), plus 98 Salvage cosmetics and nine starter items. Use its modular art and distinct combat patterns while retaining this document's newer learning, spelling, question-count, accessibility and profile rules. Preserve previous equipment, totals and earning conditions. Adventure Stars remain one per player-completed learning question; Salvage remains one per destroyed between-mission alien, with no rewards for elapsed time. The parent authorizes extending existing thresholds with tunable increasing gaps, targeting roughly one unlock per 3-4 minutes of effective play rather than guaranteeing one. Keep the established first seven milestones per track; later tuning is in `default-config.json`. Stronger weapons add combat-only enemy difficulty and more Salvage opportunities without changing educational difficulty. Show the next reward and collection progress separately for both tracks. The redesigned builder shows one selectable component category at a time, including previews of both locked and owned parts. Retain old equipment through stable aliases and explicit legacy extras, including Titan and utility abilities. Physical-device behavior and pacing still require parent playtesting.

**Parent playtest revision (October 11, 2026):** The following requirements override older timer, hover-reading, two-choice and progression assumptions below. Implement the immediate gameplay revisions first; the larger builder/progression work is the new Milestone 4, followed by PWA/release verification in Milestone 5.

- Missions finish after a parent-defined number of completed questions, not a time limit. Parents compose and reorder subject blocks (for example, six Words then four Math, or split those across alternating blocks). Teaching and guided player completions count as questions; incorrect attempts retry the same question and never consume another slot. Display completed/total questions and an approximate duration before launch. Pauses, retries, Help and reading speed can extend that estimate; there is no answer deadline. Finish now always remains available. Preserve old save/evidence fields without using their timer settings as current mission limits.
- The Parent area entry and entire parent interface receive no automatic title, mouse-over or focus narration. Explicit word/sound previews remain available. Descending answer pods and their text receive no automatic mouse-over or focus narration, including transparent free-steering pods. Required prompts, Replay and Help remain available; other child-facing menu reading remains optional.
- New word targets start with modeled single-choice teaching. After teaching, use two choices; after one eligible independent correct target choice, use three; after two, use up to four. Progression is per target/profile and excludes Help, teaching, retries and combat. Use distinct, enabled, approved, already-introduced distractors; if fewer exist, show fewer choices without fabricating content. Math starts with four unique bounded options. Keep all options equally readable and collectable on desktop and phones.
- Math offers parent-controlled counting visuals on by default. Addition shows the first operand as blue circles and the second as green diamonds. Subtraction shows all starting objects, with the removed group crossed out/marked red; do not start with only the remainder as if it were the original amount. Always include clear grouping and shape cues, including zero. Since counting reveals the result, visible counting support marks the question assisted before any choice; parents may turn it off for independent mental arithmetic. Help can still reveal an accurate ten-frame.
- Starfield has visible stars travelling past the ship. Ice and Magma show scrolling terrain beneath the ship, using ice floes/cracks or lava channels/rock respectively, without a starfield overlay. Keep answer text opaque and readable; honor reduced effects.
- A successfully saved completion launches one visual Build Star from the capture location to the HUD counter; increment the displayed counter on arrival. Keep authoritative reward writes idempotent and immediate, preserve rewards if landing interrupts the cosmetic animation, and use a brief calmer cue under reduced effects.
- Combat enemies enter from beyond the top edge, with time to react. Remove the old spawn at a leftover answer pod beside the player. No weapon, terrain or enemy may select or hint at unresolved answers.

Milestone 4 owns requests for combat duration tied to upgrades, interactive visual customization, visual next-unlock enticement, automatic equip with continuous previews, and revised permanent/session progression. Existing rewards must not be erased when the new curve arrives. See the milestone requirements and gates below.

**Parent requirements revision (October 11, 2026):** The parent area must support multiple independent child profiles and understandable session reports. Each report shows newly introduced words versus familiar words practiced, correct and incorrect answer attempts, assisted or modeled completions, mission count, total elapsed play time, and time spent in menus versus active missions. Reports are derived from saved, profile-scoped events and timing records. Parents can reset selected progress categories or set a profile's collection counts without affecting other profiles; make the scope and effect clear before applying a reset. Profiles and their words, evidence, sessions, inventory, settings, and audio remain isolated on this device.

**Profile image update:** In the parent area, each profile can choose a distinct pixel-style badge using Starburst, Shield, Comet, Pixel planet, Diamond or Rocket shapes, eight named colors, and one A–Z letter. Custom images must be static PNG files, exactly **128 × 128 pixels**, at most **128 KB**, encoded as 8-bit RGB or RGBA without interlacing; transparency is allowed. Validate the actual bytes and dimensions, preview before saving, keep errors understandable, and allow returning to a generated badge. Images stay with their profile in local storage and full ZIP backups, appear in the parent selector and hangar, and survive ordinary settings saves and progress resets. Older profiles without an image use a default badge.

Answer completions award **Adventure Stars**. Adventure Star unlocks alternate between map, weapon, and burst ability upgrades; cosmetics are not part of this reward track. A separate **Salvage** track awards collectible salvage for shooting alien ships in an optional arcade activity between learning missions. Salvage unlocks cosmetic ship parts through a visible, non-random collection track. Combat never grants Adventure Stars or changes learning evidence.

**Implementation tuning after review:** Adventure rewards are Twin cannon at 5, Ice Ring at 15, Shield bubble at 25, Prism beam at 40, Slow field at 60, Magma Station at 80 and Pickup magnet at 110. Inventory version 4 preserves every reward already earned under versions 1–3, including the former 60-star Magma unlock. Parent count adjustments retain ownership; an explicit reset of that collection clears it. A history reset retains collected rewards and balances; resetting the word collection retains sound content. Foreground session timing accounts separately for menus, mission wall time and Salvage; active mission time excludes pauses. Count first word introductions from historical events without presenting repeated teaching as another newly learned word.

**Keyboard spelling request (October 11, 2026; timing revised October 12, 2026):** Implement spelling reinforcement now, overriding the older deferral below. Add it as an optional subject block in the same missions using the selected profile's active, approved word list. Speak the word and hide its spelling until the player types it or requests Help. Keyboard entry checks each next letter: retain/display correct letters, play an error sound on an incorrect letter and leave the correct prefix intact. Allow **25 seconds for the first letter**, starting after the spoken prompt, then reset to **15 seconds after each letter/punctuation press**, including incorrect attempts (Backspace and repeats do not reset it). Add **two seconds** to post-spelling combat; pauses, Replay, Help, audio recovery and saving do not consume that input budget. Award one Adventure Star only after the whole word is typed. At timeout, stop input, retain letters and offer another timed attempt on the same prompt; no passive reward or shield loss. Record spelling completions, letter errors and timeouts separately from recognition, with mistakes, timeout retries and revealed models excluded from independent success. Preserve existing mission compositions; parents enable Spelling and add/reorder/count its blocks. Keyboard entry is the current slice; falling letters remain future work.

The Milestone 4 ship builder is a standalone page. Keep the assembled ship centered, with labeled part sections arranged around it. Every part option, locked or unlocked, uses a visual preview of the change it makes (hull silhouette, wing shape, weapon pattern, and equivalent visuals for other sections). Selecting an owned option applies and saves it immediately, with continuous ship/effect previews. Produce or adapt original, consistent part-icon assets for choices that existing art cannot represent clearly; existing assembled ship SVGs may be used to derive hull/wing thumbnails.

**Parent playtest update (October 10, 2026):** Missions now default to **three minutes** of active play, with a saved parent choice of 1–5 minutes. This overrides the original four-minute tuning below. Lasers fire only in post-answer drone combat; word choices use ship collection. Drone destruction currently supplies arcade effects, with no extra points, Build Stars, or power. Word completion supplies the star, shield restoration, and power charge.

**Product promise:** Fly a satisfying 1990s-style arcade spaceship, collect the answer you hear, blast through a spectacular reward wave, and visibly build a better-looking ship by practicing.

**Parent reading-access update (October 10, 2026):** Read each screen's title on arrival and read hovered text/controls (also keyboard focus), with a saved speech toggle on every screen. A device voice selected in the hangar saves immediately and takes priority throughout the game, including reviewed words with saved recordings. This overrides recording-first narration and approvals tied to one voice below; unreviewed words still need pronunciation approval, and remote speech still requires explicit consent. Hearing a candidate word is listening help and cannot count as independent reading; it does not highlight the correct answer. Page narration waits for required game instructions and pauses active play while speaking. Disabling page speech leaves required word prompts enabled.

This specification is the implementation authority. Reference images are mood boards only. Numeric tuning values are initial design hypotheses, not validated educational prescriptions. Do not claim that this game treats a condition or that in-game performance proves reading mastery.

**Parent speech-speed update (October 11, 2026):** New-word teaching, Help/modeling, corrections, and Replay speak at 75% of the voice's normal speed (the midpoint of the requested 70–80% range). Ordinary independent prompts, automatic confirmations, and page/menu reading keep normal speed. Replay repeats audio without newly revealing the answer or marking assistance; Help reveals/highlights the answer and records assistance. During already-revealed teaching they can sound similar. Device modeling says “Let's learn” before the word. Slow recorded words preserve pitch; recorded instruction cues keep normal speed. Interrupted audio retains its selected rate on resume. These rules supplement the audio section below.

## 1. Decisions and boundaries

### 1.1 User-confirmed requirements

| Area | Decision |
| --- | --- |
| Player | A six-year-old who likes Minecraft and is comfortable with WASD, a mouse, and mobile games. |
| First game's appearance | 1990s pixel-art ships, enemies, maps, and effects; modern, readable menus. |
| Mission length | Four minutes of active mission time. Pauses, explicit help breaks, loading, and menus are outside that clock. |
| Content | Parent can paste weekly words and inspect/edit their age and encounter frequency. New words should appear more often. |
| Subjects | Start with two or three; blend by default, allow individual selection and disabling. |
| Rewards | Permanent, visible achievements; new ships, weapons, and customizable ship parts. |
| Maps | Different environments with distinct visual challenges; no substantial story. |
| Platforms | PC, iOS, Android. |
| Save behavior | Independent progress per browser/device initially; support future sync architecturally, but do not implement it in v1. |
| Sound | Clear friendly narrator, replay, separate volumes, and appropriate phonics audio. |

### 1.2 Defaults chosen to complete the design

Implement **three subjects** in the first complete release: word recognition, basic letter-sound phonics, and addition/subtraction within 0-10. Implement a words-only vertical slice first, not all three simultaneously.

Use a forgiving shield/rescue system with no mission restart, no loss of earned parts, no streak reset, and no speed-based learning score. These are design defaults based on the user's priorities; the user did not explicitly choose a traditional failure rule.

Default subject allocation is approximately **60% words / 20% phonics / 20% math**, delivered in short blocks rather than changing subjects every answer. Default effects are energetic after a choice and quieter while reading. Start with one local child profile and a simple parent area.

### 1.3 Explicitly outside v1

Sentence missions, spelling bosses, cloud accounts/sync, native app-store packages, multiplayer, leaderboards, voice grading, generative AI during play, subscriptions, ads, loot boxes, purchase currency, daily streaks, a substantial story, a general-purpose level editor, and a second game genre.

Preserve extension points for later learning modes, but do not build speculative screens or backend services. Sentence reading remains deferred. The later keyboard spelling request above authorizes the concrete spelling slice in Section 17.2.

## 2. Technology decision

### 2.1 Selected stack

- **Language:** TypeScript with strict checking.
- **Game engine:** Phaser **4.2.1**, pinned exactly for the initial implementation.
- **Build:** Vite.
- **Menus and parent interface:** React, HTML, and CSS; no per-frame gameplay state in React.
- **Delivery:** Browser-first Progressive Web App (PWA), served over HTTPS.
- **Data:** IndexedDB for local profile, content, events, and imported audio blobs.
- **Offline:** Versioned service-worker caching for the shell, art, and approved audio assets.
- **Tests:** Vitest for pure logic; Playwright for browser workflows; manual testing on actual iOS and Android devices.
- **Backend:** None in v1. No required paid API or provider key.

Phaser's official stable download page identified 4.2.1, released July 9, 2026, when checked for this design. Use the matching v4 API documentation and a tested compatible starter; do not mix a Phaser 3 tutorial's renderer internals with v4 code. Pin resolved dependencies and commit the lockfile. If the implementation environment cannot obtain the pinned version, report the exact blocker rather than silently substituting another major version. [S1]

This choice prioritizes one web-first codebase and a low-friction URL launch over native app-store delivery. A later Capacitor wrapper is possible, but packaging, native SDK setup, store review, and testing would remain separate work. [S2]

### 2.2 Platform contract

The supported release target is desktop Chrome/Edge, Safari on iPhone/iPad, and Chrome on Android, with current device/browser versions recorded in the test report. Home-screen installation is an enhancement, not a requirement to play. Do not require fullscreen or a successful orientation-lock request.

Use HTTPS for deployed PWA functionality. Development can use the appropriate localhost setup; opening the built HTML with `file://` is not the supported launch path. Cache installation must complete before claiming that the app is offline-ready. Service workers enable this caching, but do not by themselves guarantee that every asset or voice works offline. [S3]

### 2.3 Reality checks

Browser speech voices vary by device and can be local or remote. A browser TTS utterance is not a downloadable audio file; do not represent it as a cached recording. The Web Speech API's `localService` flag is useful capability information, not a substitute for an airplane-mode test. [S4]

Browser storage is not a permanent backup. User clearing, quota pressure, or eviction can remove data. Request persistence where available, handle failures, and offer a portable full backup. [S5]

No game, audio pack, production sprite sheet, or platform compatibility test is delivered with this document. Codex must implement and verify them.

## 3. The learning and play contract

The design separates **recognition/learning**, **motor control**, and **rewards**. It must never equate a collision, a missed object, or an unanswered question with definitive evidence that the child cannot read.

Reading practice should include letter-sound connections and decoding, not exclusively repeated whole-word matching. Foundational reading guidance also includes connected-text practice; this first release supplements, rather than replaces, reading sentences/books with an adult. [S6]

Five non-negotiable rules:

1. Before a choice, answer correctness must not be detectable from color, sprite, motion, position, audio, particles, collision behavior, or weapon interaction.
2. Large action rewards happen after an answer is resolved; the reading area stays legible during a choice.
3. Help, correction, and unassisted first choices are recorded differently. A revealed answer is not independent success.
4. Previously earned items are permanent. Rescues, mistakes, and quitting do not take them away.
5. The parent sees practice evidence, not a diagnostic score or an unqualified "mastered" label.

## 4. Player journey and four-minute mission

### 4.1 First launch

First launch offers a large Play button, a brief audio check, and an optional nickname. Do not require an account, date of birth, reading test, or email. A 30-45 second optional flight tutorial is outside the mission timer and teaches moving, collecting one demonstrated pod, replaying speech, and pausing.

The parent can accept the seven supplied sample words, preview their voices, and enable the starter phonics pack after its audio is available. Audio-dependent subjects without a working voice/asset must not silently produce silent questions.

### 4.2 Normal daily loop

`Hangar -> choose map and subject mix -> four-minute mission -> earned-parts reveal -> customize ship -> Done or Play again`

The hangar shows the actual assembled ship prominently. One persistent construction rail shows the next visible part and its progress. Show one primary Play button; place parent controls behind a deliberate three-second hold or parent-set PIN. That gate is an accidental-access barrier, not a security boundary.

### 4.3 Default subject schedule

Plan these blocks against the active mission clock:

| Planned interval | Subject |
| --- | --- |
| 0-72 seconds | Words |
| 72-120 seconds | Phonics |
| 120-192 seconds | Words |
| 192-240 seconds | Math |

Switch only between questions. A question that crosses a planned boundary remains the same question; the next one uses the subject appropriate to the current clock. The allocation is a target, not a promise of an exact number of questions or exposures.

A small icon change and brief spoken cue announce a subject switch. Never leave old answer pods alive when changing a subject or spoken target.

The pre-mission screen provides Mixed, Words, Sounds, and Math. An advanced panel toggles subjects and adjusts proportions. Disabling subjects renormalizes the remaining weights and rebuilds the block schedule. A single enabled subject occupies all four minutes. Never silently re-enable a disabled subject; prevent launch when all are disabled.

If an enabled subject has no valid content or audio, show that before launch and offer to continue with the available enabled subjects. Do not make that choice silently.

### 4.4 Time and stopping rules

The 240-second mission clock uses monotonic elapsed time, not frame counts or the system calendar. It advances during normal prompts, choices, feedback, and combat. It stops during explicit pause/help breaks, backgrounding, interrupted audio recovery, and loading. Thus elapsed wall-clock play can exceed four minutes.

At 240 seconds, stop spawning and scoring. Finish any already-playing short spoken clip, clear unresolved pods without damage, mark unresolved questions `mission_end_unanswered`, and play a short landing transition outside the clock. Never require a final correct answer to exit. A prompt interrupted by landing is not scored wrong.

Pause exposes Resume and Finish now. Finish now preserves earned parts and resolved-practice rewards; there is no abandonment penalty. No automatic next mission and no countdown urging another round. The normal result screen emphasizes the new part, offers Done prominently, and keeps accuracy in the parent area.

## 5. Core arcade mechanics

### 5.1 The repeating cycle

`Announce -> answer pods descend -> choose -> short feedback -> powered combat burst -> next question`

The background continuously scrolls during ordinary play. Pods descend in stable lanes. The ship is animated throughout. The game should feel alive, but only one educational target is active at a time.

Typical initial cycle: about 1-2 seconds of speech, a variable choice period, and four seconds of rewarding combat, growing through the session tiers to nine seconds. Spelling adds two combat seconds. These are tuning ranges, not answer deadlines. Aim initially for roughly 10-18 resolved questions per mission, but never add pressure or skip correction to achieve that count.

### 5.2 Prompt and choice state

For a word-recognition challenge, speak `Find black.` The screen shows a speaker icon and `Listen and collect`, **not** the printed word `black`. A new word starts with modeled single-choice teaching. Later prompts grow from two choices to three and then up to four after eligible independent successes.

Each answer pod sizes to its own label plus modest padding, rather than stretching every pod to a fixed lane width. Four-choice prompts use four horizontal columns across the playfield with alternating high and low settled positions, not a two-by-two grid. Keep the four labels readable within their columns; wrap or reduce label font size as needed on narrow screens. Pods use the same visual treatment and approach speed. They can pulse gently but must not rotate their labels, cross lanes, overlap, or reverse unexpectedly. Color variety is allowed only when sampled independently of correctness and reshuffled across presentations.

During a choice, ordinary weapon shots and all abilities ignore **every** answer pod. There are no answer-colored shields, special correct-word glows, pre-choice targeting reticles, magnetic selection, differentiated hit sparks, or collision sounds that leak the answer.

Default movement is free steering within the lower play region. Slow answer pods reach a stable collection row and hover rather than falling out of reach. After approximately eight seconds without a choice, reduce scene motion and offer Replay or Help, without speaking over the current clip. No automatic wrong answer or increasing damage occurs because the child takes time.

### 5.3 Collection and movement errors

A capture commits after the ship's collection field overlaps a pod's capture region for 200 milliseconds. Render a neutral capture ring on whichever pod is being approached; it does not reveal correctness. This brief dwell reduces glancing-contact errors while retaining collect-by-flying gameplay. All input modes use the same dwell rule.

A parent-selectable Precision control preset allows direct tap/click on a pod to command capture, useful for separating reading choice from steering. It is available for accessibility, not required in the default shooter experience.

Record the input mode, help state, collision source, and timing. Label the result as a game selection. Do not infer a clinical motor/reading explanation from the event. A clearly scripted demo, automatic assist, mission end, or user-requested skip cannot count as an independent correct response.

### 5.4 Correct collection

On the first correct collection or a guided retry:

- Say the word or answer clearly once; use restrained praise and no overlapping chatter.
- Close the educational question so it can be scored/rewarded only once.
- Award one Build Star for a player-completed practice cycle, whether independent or guided.
- Add one unit to the temporary power meter and restore one shield point, capped at three.
- Strip labels from uncollected answer pods and convert them into obvious scrap drones.
- Release a short combat burst with upgraded shots, enemy formations, pixel explosions, and pickups.

The answer has already been selected before a laser can destroy the former decoys. This preserves the requested distant shooting and explosive payoff without allowing the weapon to solve the next question.

### 5.5 Incorrect collection

A first wrong collection subtracts **one shield point at most for that question**, causes a small recoil/spark, and briefly freezes harmful motion. Say `Let's try that one again`, then replay the target. Avoid a loud failure buzzer, insulting labels, a red full-screen flash, or a long lecture.

Keep the same target for a supportive retry; reshuffle the remaining options so location is not the lesson. On a second wrong choice or Help, model the answer with a highlight and spoken word/sound, then let the child complete the capture. All subsequent outcomes for this question remain assisted/retry outcomes, even if the eventual selection is correct.

Automatic removal of an incorrect choice is already assistance. Do not call the subsequent choice independent. Assisted completion can earn the same one Build Star; it cannot erase the original first-attempt record or advance the independent-review status.

### 5.6 Health and rescue

Start with three shield points. Default maps do not inflict additional environmental damage while a question is active. During combat bursts, hitting an obstacle can remove one point with at least 1.5 seconds of invulnerability between hits.

At zero, a rescue drone restores shields after a short protected animation. Preserve all earned currency and all permanent parts. Cancel damaging entities and guarantee a safe restart position. A rescue does not replace or score an unresolved learning question; return to it with support.

There is no Game Over screen in v1. Optional traditional arcade lives are a future mode, not an incomplete release feature.

### 5.7 Weapons and temporary powers

| Item | Behavior | Answer safety |
| --- | --- | --- |
| Pulse blaster | Starter upward shots; auto-fire by default. | Ignores every unresolved answer pod. |
| Twin cannon | Two parallel streams in the burst phase. | No answer-specific target logic. |
| Prism beam | Short beam across a combat lane with dramatic pixel sparks. | Disabled against all unresolved pods. |
| Shield bubble | Absorbs ordinary combat damage. | Still records an incorrect word selection; cannot create learning credit. |
| Slow field | Reduces world/pod approach speed. | Does not change relative pod behavior or correctness. |
| Pickup magnet | Attracts scrap and power pickups only. | Never attracts words, letters, or answer numbers. |
| Nova burst | Clears non-educational enemies after an answer is resolved. | Cannot remove or reveal choices. |

The temporary power meter has three segments. Each player-completed practice cycle adds one, capped at three. Pressing Power at full charge spends all three for the equipped burst ability (Nova initially). An activation requested during a question is visibly queued for the next combat burst; it cannot clear choices. The ordinary post-answer burst starts at four seconds and advances through the existing session tiers to nine seconds, independent of whether the meter is full. Spelling retains two extra seconds on top.

The first vertical slice implements the pulse blaster, shield, and powered burst. Add the other weapons/powers in the progression milestone. Keep weapon power separate from learning difficulty. A wider beam should not unlock harder words automatically.

## 6. Subject implementation

### 6.1 Word recognition

Normalize the supplied list to seven unique lowercase entries:

```text
class
black
plug
what
put
rug
kids
```

`black` was provided twice. Treat it as one content item, not double weight. Preserve an optional display-case override, but use lowercase by default.

Use these as the first active homework list. Do not silently replace them with easier words or import the long words pictured in earlier concept art.

Suggested starter distractor pairs, always drawn from enabled approved content:

| Spoken target | Example options |
| --- | --- |
| black | black, rug |
| plug | plug, kids |
| what | what, class |
| put | put, black |
| rug | rug, what |

Do not use `plug` versus `rug`, or `put` versus `plug`, as the first trial for a new word. Similar distractors can be introduced after easier, independent successes. Avoid always using an obviously longer/shorter decoy; shape-only strategies should not consistently work.

New words get a brief teach pass before their first independent test: show the word, play it, optionally highlight parent-approved sound chunks, and let the player capture it. That event is `modeled`, not independent. Revisit it after intervening targets.

A normal heard-word matching task measures performance on that recognition activity. It does not prove that the child can read that word aloud or use it in connected text.

### 6.2 Phonics

Start with **hear a sound -> select a printed letter**, not whole-word sound-category riddles. A provisional starter sound set is `/m/`, `/s/`, `/t/`, `/p/`, short `a`, and short `u`; the parent can enable/disable each to match instruction. These are proposed starting content, not a claim that the child has already learned them.

Example: play a clean `/m/` sound and present `m`, `s`, and `t`. Do not display the answer letter in the prompt. Use neutral letter cards rather than pictures that name the answer for him.

Every phonics item requires a verified spoken-sound asset or an approved recording. Do not pass strings such as `/m/`, `mmm`, or a letter name to generic TTS and assume they produce the intended phoneme. Stop consonants must be professionally/parent reviewed to avoid teaching an added vowel. Sounds must match the family's instructional dialect.

The content validator must know which graphemes are valid for a sound. Do not ask for one correct `/k/` answer while presenting both `c` and `k` as if only one is valid. Similarly, single-letter sounds, letter names, and multi-letter graphemes are distinct tasks.

Add supported CVC blending only after enabling a reviewed mapping and sound assets. For example, `rug` can have an approved three-sound blend. Do not derive phonics eligibility from word length alone. The supplied list also contains consonant clusters and less elementary spelling-sound relationships. In particular, the `u` in `put` has the vowel shown in Cambridge's pronunciation, not the short-u sound in `rug`; it must not enter a generic short-u drill. [S7]

Blending is optional within the v1 phonics content pack. If that pack is absent, letter-sound missions remain sufficient for the v1 subject. Do not auto-generate letter-to-sound mappings for arbitrary pasted words.

### 6.3 Math

Default mathematical domain:

```text
Addition:    a,b are integers in [0,10], and 0 <= a+b <= 10.
Subtraction: a,b are integers in [0,10], and 0 <= a-b <= 10.
```

Thus `6 + 4` is allowed, `8 + 7` is not, and `3 - 5` is not. Include meaningful practice with zero. Balance addition and subtraction by a configurable 50/50 target; sample valid fact pools rather than rejection-looping indefinitely. Keep the learning history for `3+4`, `4+3`, and `7-4` separate, although a fact-family ID may link them.

Show `4 + 3 = ?`, optionally speak it, and descend two or three unique numeric options containing exactly one `7`. Use bounded nearby distractors, not negative values or values above ten. Do not display the computed answer before the choice.

Help can open a ten-frame, a number line, or counting objects with a small addition/removal animation. A representation that makes the answer visible sets `assisted=true`; it is still worthwhile practice, but not independent mental arithmetic.

Start with the full 0-10 domain available and a parent option to restrict to 0-5. Do not silently raise the number range based on flying performance. Later patterns such as missing addends and comparisons are out of v1.

### 6.4 Difficulty adaptation

Maintain three separate settings:

- Educational challenge: taught/untaught content, distractor similarity, and approved phonics patterns.
- Reading support: two versus three choices, modeled example, hint availability, and audio replay.
- Arcade demand: ship speed, obstacle density, visual intensity, and burst-phase enemy movement.

After repeated struggle, offer or apply more reading support without making the ship feel worse. Adjust between questions, not halfway through one. Never introduce an untaught phonics pattern just because the player has been good at dodging.

Repeating the spoken prompt alone is not an answer-revealing hint. Track replay count separately. Do not reward response speed or penalize requests to hear the word again.

## 7. Controls and responsive layout

### 7.1 PC

WASD or arrow keys steer. Normalize diagonal movement. Mouse clicks operate menus and optional precision capture. Auto-fire is on initially; an optional manual-fire setting uses left mouse or Space for ordinary shots. Shift or right mouse activates an earned combat power. `R` replays the prompt and `Esc` pauses.

Keyboard capture only applies while the game has focus. A parent typing `class` in the word editor must not move a hidden ship. Right-click suppression is restricted to the game surface. Use relative pointer movement for mouse-steering mode; no mandatory pointer lock.

### 7.2 Touch

One-finger relative drag steers, with a configurable offset that keeps the ship visible above the finger. Pointer capture and `touch-action` rules prevent scrolling the page during steering. Auto-fire avoids requiring a second finger. Large Replay, Power, and Pause controls stay outside the principal collection area.

Use an actual minimum 44 CSS-pixel interactive target, not merely 44 logical canvas units. A touch intended for Pause or Replay must not also steer/select. Pointer cancellation, focus loss, and device interruption pause safely.

### 7.3 Layout

Use a logical **720 x 1280 portrait playfield**. On phones it fits the viewport and safe areas. On desktop/tablets it remains a stable central portrait play area, with optional decorative side panels. Side panels may show the equipped ship, next unlock, and map; they must not show the current answer or word list during an independent question.

Use sharp pixel-art textures for sprites, but render words, letters, numbers, and menus with readable non-pixel type. Target at least 24 CSS pixels for answer text at the actual device scale. Reduce from three choices to two for longer words or small viewports rather than truncating, wrapping a single word, or shrinking it unreadably.

Example phone structure:

```text
+--------------------------------+
| shields     flight progress  |||
| [speaker] Listen and collect   |
|--------------------------------|
|                                |
|  [ black ] [ rug ] [ kids ]     |
|      slow, stable approach      |
|                                |
|         collection row         |
|              ship              |
|                                |
| [Replay]   drag area   [Power]  |
+--------------------------------+
```

The sample words above illustrate choices, not correct-answer styling. The actual target is audible only in recognition mode.

### 7.4 Accessibility and sensory settings

Separate Narration, Effects, and Music volume. Support energetic and reduced-effects presets, with separate screen-shake control. No strobe effects or full-screen rapid flashes. Set screen shake off by default while reading; even the energetic preset reserves large effects for resolved-answer combat.

Honor reduced-motion preferences on first setup while allowing a parent override. Preserve legibility and clear pod outlines independently of color. Provide visible control labels, DOM keyboard focus, a printable controls/help view, and a usable precision preset. Do not claim the fast-action canvas is fully screen-reader accessible.

Game-state changes and menus should be semantically announced where appropriate, but do not accidentally announce the correct answer through accessible labels during an independent question. Equivalent answer access and help still need deliberate testing with assistive technology.

## 8. Permanent progression and customization

### 8.1 What is earned

**Build Stars** accumulate permanently from completed practice cycles. One unique question can grant at most one Build Star, regardless of retries, crashes, or duplicated callbacks. Guided completion is rewarded; automatic capture without player participation is not.

Unanswered prompts and passive time do not grant stars, but never remove existing stars. Combat kills and scrap create satisfying temporary effects and power, not extra learning credit. This prevents progress from being farmed entirely by shooting while ignoring words.

Unlocks use lifetime Build Star thresholds, not a spendable economy. The child does not have to choose between buying a part and saving for another. Thresholds are initial tuning, to be adjusted after observing actual missions.

| Lifetime stars | Visible reward |
| --- | --- |
| 0 | Scout hull, pulse blaster, Starfield map. |
| 5 | First paint palette and engine trail. |
| 15 | Twin cannon appearance/behavior. |
| 25 | Shield bubble. |
| 40 | Second wing set and cockpit decal. |
| 60 | Comet hull. |
| 70 | Slow field. |
| 90 | Ice Ring map. |
| 110 | Pickup magnet. |
| 120 | Prism beam. |
| 160 | Titan hull, large decorative exhaust and Magma Station map. |

Tune the first visible customization to happen in the first completed ordinary mission. Do not promise a specific unlock time until playtesting confirms how many questions fit comfortably.

### 8.2 The ship builder

The hangar offers a small, understandable set of slots: hull, wings, engine trail, paint, and weapon. Pieces snap together visibly; preview engine and weapon effects before equipping. This is inspired by the player's interest in building, not a Minecraft clone or a full freeform construction system.

Ship silhouettes can vary, but keep their gameplay hitbox and movement capabilities equivalent initially. New equipment should look and feel different without making older ships unusable or changing answer correctness. Keep a clear visual separation between permanent loadout and temporary in-mission power.

### 8.3 Maps

| Map | Appearance | Distinct play flavor |
| --- | --- | --- |
| Starfield | Navy space, neon planet edges, small asteroid silhouettes. | Straight enemy formations and generous empty space. |
| Ice Ring | Pixel crystals, blue-white aurora, broken ice arcs. | Gentle curved drone paths during combat; no slippery controls. |
| Magma Station | Orange furnace glows, industrial tiles, rising ember particles. | Clearly telegraphed moving gates in combat bursts; no screen-obscuring heat haze. |

Map palettes and ambient motion must never alter answer readability or encode which answer is correct. The actual challenge pods retain predictable lane behavior on every map. First release does not require boss encounters.

## 9. Parent content management

### 9.1 Paste workflow

`Parent area -> Words -> Paste -> Preview -> Add`

Accept one word per line, with comma/semicolon/tab-separated input as a convenience. Trim whitespace, normalize English case for matching, remove duplicates, and show what will be added versus already present. Do not treat repeated pasted entries as extra probability.

The initial importer supports single English word tokens, including internal apostrophes/hyphens, up to 12 characters. Longer tokens get a visible explanation and are not silently truncated. Multiword sentences go to a later dedicated module, not into the word tokenizer. Reject markup/control characters and render accepted text as text, never HTML.

An existing word remains the same content ID, original introduction date, and history. Offer an explicit `Focus this week` action; do not silently reset its age or erase progress when pasted again. Parent edits occur outside active missions or are queued until the next mission.

### 9.2 Word list columns and editing

Show Word, Introduced date, Age, Practice priority, Current relative frequency, Practice state, Last practiced, and Audio status. A details drawer shows first-choice outcomes, assisted completions, replays, and recent confusions.

Editable fields:

- Introduced date, without changing the immutable creation timestamp.
- Priority: Rare, Normal, Focus, or Paused.
- Active/inactive state, tags, and an optional display spelling/case override.
- Audio preview/override and parent-approved phonics metadata.

Show dates and age in the profile's configured timezone. Age cannot become negative; warn about future dates. Editing the date changes recency weighting, not historical events. Archive rather than destroy items with history. Unarchiving retains their ID and evidence.

If the spelling itself changes semantically, create a replacement content ID and retire the old item; do not transfer recognition history for `plug` to `plum`.

### 9.3 Frequency is not an item rarity color

Use `Practice priority` or `Appear more often` in the parent UI. Do not put rarity colors on answer pods. A Focus word should be encountered more often, not be recognizable as the correct answer from a bright special frame.

The dashboard should explain the current weighting, e.g., `New this week x6; focus x3; recent difficulty x2`. Relative weight is not a guaranteed share of an individual mission because review reservations and recent-repeat limits also apply.

### 9.4 Other parent controls

Offer subject toggles/weights, math range and operation toggles, enabled phonics patterns, default support preset, audio volumes, effects, and backup/restore. Save immediately with a visible confirmation and surface storage failures without discarding the unsaved form.

Keep progress reports descriptive: `First picks: 6 of 8`, `Completed with help: 2`, `Needs more practice`, `Ready for spaced review`. Do not present a child-facing grade or a definitive reading age.

## 10. Word scheduling and spaced review

### 10.1 Select targets, not merely background words

The scheduler controls how often a word is the **spoken target requiring an answer**. Seeing it only as a distractor does not count as target practice, successful recognition, or a review. Keep distractor exposures separately if useful.

Use explicit, deterministic functions with injected time and seeded randomness for tests. Do not put scheduler logic in the render loop.

### 10.2 Initial weighting formula

For each active, unpaused, audio-eligible word:

```text
ageDays = max(0, profile-local calendar days since introducedDate)

recency = 6 when ageDays < 7
          3 when 7 <= ageDays < 21
          1 otherwise

priority = 0.35 for Rare
           1.00 for Normal
           3.00 for Focus
           0.00 for Paused

need = 2.00 if at least one of the last three eligible first choices was wrong
       1.50 otherwise, if there are fewer than two eligible first choices
       0.50 otherwise, if ready-for-review and not yet due
       1.00 otherwise

reviewDue = 2.00 if an established review date is due
            1.00 otherwise

weight = recency * priority * need * reviewDue
```

These factors are configurable product heuristics, not an evidence-based optimal prescription. With otherwise equal factors, a word added this week starts at six times the sampling weight of a word introduced at least 21 days ago. The UI must not claim that it will appear exactly six times in every mission.

A wrong moving-game selection can increase practice frequency without being labeled a proven reading error. This factor helps decide what to practice; it is not an assessment diagnosis.

### 10.3 Review reservation and anti-repetition

For every fifth newly scheduled word target, reserve the slot for an eligible word at least seven days old when such words exist. Weight within that older pool using the same formula. Other slots draw from all eligible words. This prevents a large new weekly list from entirely crowding out old content.

Normally exclude the last two distinct target IDs. If too few candidates remain, relax to excluding only the immediately previous target; if still empty, relax the cooldown. Apply the same policy to the reservation pool before falling back to the full pool. Explain sparse-list behavior in tests and comments.

A retry does not increment the scheduler's new-target counter. A modeled first introduction is a target exposure but not an independent success. After a modeled introduction, prefer at least two other target IDs before testing it; relax only for small lists.

Keep a short coverage queue so every newly activated word gets an initial modeled introduction before repeatedly favoring a small subset. Drain that queue in ordinary, non-reserved word slots. The main weighting formula governs subsequent practice. Parent-paused words never enter any target or distractor pool.

With only one eligible word, offer visibly labeled Teach-only practice, with no independent recognition status; do not invent a false-choice assessment. With zero eligible words, show a setup requirement. An optional separate decoy library must be parent-approved, not silently injected.

### 10.4 Practice status, not a mastery claim

Maintain statistics separately for recognition, phonics skill, math fact, and future spelling/reading tasks. Recognizing `black` does not establish that the child can spell it.

Use these parent-facing statuses:

- **New:** no eligible independent first-choice evidence yet.
- **Practicing:** some evidence exists, but review criteria are not met.
- **Ready for review:** at least five of the last six eligible first choices were correct, spanning at least three missions and two local calendar days.

An eligible first choice occurs before answer-revealing help on a genuinely multi-choice question. Speech replay alone is allowed. A wrong first choice remains wrong in this metric even if a guided retry succeeds. Timeouts, interruption, and no answer are excluded from this accuracy denominator and displayed separately.

This readiness threshold is a conservative design heuristic for scheduling, not a validated test. Display the sample size and assistance count with the status.

After becoming ready, schedule review at one day, then three, seven, and fourteen days after successful due reviews in later missions. Do not advance multiple review intervals in one mission. An early extra practice success does not postpone an already scheduled review. A wrong due-review first choice returns the item to practice; no reward is revoked.

### 10.5 Distractor generator

Select unique, parent-approved items appropriate to the subject. Do not include an equivalent correct answer twice, a homophone that makes an isolated spoken-word prompt ambiguous, or two graphemes that both satisfy the same sound question.

For unfamiliar targets, use reasonably distinct decoys. Introduce similar known alternatives gradually after independent successes. Use word length and edit distance only as hints to a reviewed rule set; these do not determine phonics difficulty or pronunciation.

Randomize position independently on each question/retry. Randomize decorative color independently from position and correctness. Do not persist a word-to-color or word-to-lane mapping.

## 11. Audio implementation and content quality

### 11.1 Delivery order

Use this audio resolution order for a target:

1. Parent-provided or bundled, approved recorded clip.
2. A selected local device TTS voice for whole words and ordinary sentences/numbers, after preview.
3. A remote device TTS voice only after the parent accepts that text may be processed by that service.
4. A visible audio-unavailable state; never silently substitute a printed answer and still score the trial independent.

The first release does not require an online speech-generation service. A consistent friendly US-English narrated starter pack is preferred, with a voice preview and replacement mechanism. Weekly words can use device TTS immediately where it works; they do not require re-deploying the app.

For phonemes, skip generic TTS fallbacks: use verified clips or disable the unsupported sound item. A placeholder beep is not phonics audio. Distinguish `recorded`, `device_tts_local`, `device_tts_remote`, and `unavailable` in diagnostics.

### 11.2 Speech playback rules

Create/resume the Web Audio context from the user's Play/Enable sound interaction. Handle suspended contexts and reinitialization after a phone call/backgrounding. Browser autoplay behavior requires explicit attention to user interaction. [S8]

Only one instructional voice plays at a time. Cancel stale queued speech when changing screens, targets, or replaying. Replay repeats the current question, not the next queued one. Completion/error callbacks must be tied to the current prompt ID to prevent late speech events advancing the wrong state.

Duck music and effects while narration plays. Keep word endings audible; do not pitch-shift instructional speech for power-ups. Show an unobtrusive sound-activity indicator without spelling the hidden target. No countdown or collision damage may run while recovering from missing/interrupted prompt audio.

### 11.3 Parent audio controls

Provide a selected-voice preview, per-word preview, pronunciation override text, and optional audio-file upload. TTS override text is separate from the printed word. Do not change display spelling to fix pronunciation.

A bundled clip must carry an asset ID, locale/dialect, transcript or sound ID, approval state, and content hash. Maintain an audio coverage report for active words and sounds. Audio assets referred to in future manifests must exist; do not create code paths that silently succeed for missing files.

### 11.4 Offline claims

Expose separate states: `Game assets cached`, `Active recorded audio cached`, and `Device speech requires verification`. An Offline ready label is permitted only for a playable selected content set with available audio, not merely because a service worker is registered.

Support recorded-audio offline play after download. Custom weekly words depending on a remote voice require an honest connectivity warning or an uploaded recording. Do not claim to capture browser speech as a reusable audio file. [S3, S4]

### 11.5 Audio and privacy scope

No child's voice recording, speech recognition, microphone permission, or cloud transmission is needed by the main game. Parent audio upload works without a microphone. An in-app parent recording tool is optional and should not delay v1.

Keep web assets local to the deployment when practical. No analytics, advertising, or third-party tracking SDK. Do not put API secrets in the browser bundle. Future cloud TTS/sync requires a new explicit design and consent review.

## 12. Data model and local persistence

### 12.1 Required records

| Record | Essential fields |
| --- | --- |
| Profile | id, optional nickname, createdAt, timezone, locale, settings, deviceId. Multiple records are selectable in the parent area. |
| Word | id, normalizedText, displayText, createdAt, updatedAt, introducedDate, priority, active, source, tags, audioRef, pronunciationOverride, phonicsMetadataRef. |
| Phonics item | id, taskKind, soundId, allowedGraphemes, reviewedMappings, locale, approvedAudioRef, enabled. |
| Math fact | stable fact key, operation, a, b, result, factFamilyId. |
| Practice event | eventId, profileId, deviceId, sessionId, promptId, contentId, subject, phase, attemptIndex, choice, firstChoice, priorHelp, replayCount, inputMode, outcome, timestamp. |
| Session | id, profileId, seed, plannedSubjects, activeDurationMs, startedAt, endedAt, endReason, completedPromptCount, and a saved breakdown of menu/mission elapsed time. |
| Practice aggregate | profileId/contentId/skill key, eligibleFirstChoices, assistedCompletions, lastPracticedAt, practiceStatus, reviewDueAt, reviewStage. |
| Reward grant | unique grantKey, profileId, sessionId, promptId, Adventure Stars, createdAt. |
| Inventory/loadout | profileId, Adventure Stars, Salvage total, unlocked item IDs, hull, wings, trail, paint, weapon. |
| Audio asset | id, source, transcript/soundId, locale, approval, hash, mimeType, blob or bundled path. |

Use UUIDs or comparably collision-resistant IDs for newly created user content/events. Seed content has explicit stable IDs. Do not use an array index as identity. Store UTC event timestamps and calculate parent-facing dates using the profile timezone. The bundled starter pack leaves dates unset; assign introduction dates when first imported rather than pretending homework began on this document's date.

### 12.2 Event semantics

Suggested outcome enum:

```text
independent_correct
independent_incorrect
assisted_correct
assisted_incorrect
modeled_completion
no_response
user_skipped
mission_end_unanswered
interrupted
```

Record first attempt and eventual resolution separately under one prompt ID. Do not retroactively overwrite an incorrect first choice with `correct` after a retry. `modeled_completion` and `assisted_correct` can earn a practice reward when the player completes capture, but never advance independent review evidence.

Score results from logical prompt state, not from sprite text, colors, animation names, or scene positions. Store the correct answer only in the challenge data needed by local game logic; this is a local learning game, not anti-cheat software, but it must not leak into the ordinary UI.

### 12.3 Transactional safety

Persist the practice event and associated reward changes atomically when resolving a question. Enforce a unique reward grant key based on `(profileId, sessionId, promptId)`. Multiple collisions, duplicate callbacks, reload, or retrying a failed write cannot grant a second star.

Persist first-choice evidence when committed, not only at the final results screen. Keep in-memory state and the saved event ledger consistent through a repository API. On a failed write, show a parent-visible nonfatal warning, retain pending data for retry, and never say Saved when it was not saved.

Maintain a schema version and test migrations with backups. Avoid destructive automatic migration on a parsing/version error. Prevent simultaneous active play in multiple tabs for the same local profile, or coordinate writes so state/rewards cannot race.

### 12.4 Backup and manual transfer

Provide two separate exports:

- **Word list JSON:** content, introduction dates, priorities, and approved metadata for moving homework lists; no automatic replacement of progression.
- **Full backup ZIP:** versioned manifest, profile, content, settings, session/event data, inventory, and imported audio blobs. Built-in assets can be referenced by version/hash rather than duplicated.

On import, validate schema, sizes, media types, references, and version. Show a preview. Full restore replaces the selected local profile only after explicit parent confirmation and offers a backup of the existing state first. Content-only import merges by explicit ID or normalized word, preserving history and asking about conflicting dates/priorities.

Use conservative import limits, such as 5 MB for JSON and 100 MB uncompressed for a full backup; reject oversized archive entries and paths that escape the package. Treat all imported text as untrusted display data.

Manual transfer is not synchronization. Explain that progress on two devices will diverge and there is no v1 automatic merge. Browser and installed-home-screen storage behavior must be tested; do not promise that every launch context shares one save. [S5]

### 12.5 Future synchronization seam

Define a `ProgressRepository` interface backed by a local implementation. Keep stable content IDs, event IDs, device IDs, timestamps, and a reward ledger so a later sync service can reconcile them. Do not create fake login screens, an inactive cloud database, or pretend that `updatedAt` alone solves event conflicts.

## 13. Game architecture and state machine

### 13.1 Suggested project structure

```text
src/
  app/                  React shell, routes, menus, accessible controls
  parent/               word editor, content settings, reports, backup UI
  game/
    scenes/             boot, play, effects, hangar preview
    entities/           ship, pod, enemy, pickup
    systems/            movement, collision, weapon, effect, challenge bridge
  learning/
    challenge/          shared challenge contract and validators
    words/              content normalization, decoys, word task generator
    phonics/            reviewed sound/grapheme tasks
    math/               bounded fact generation and numeric decoys
    scheduling/         weighting, coverage queue, review, anti-repeat
    evidence/           event aggregation and practice-state rules
  progression/          reward grants, unlock definitions, loadout validation
  audio/                audio resolution, speech queue, ducking, capability check
  storage/              IndexedDB repository, migrations, backup import/export
  platform/             pause/visibility, touch, viewport, PWA integration
  content/              starter pack, map definitions, content validation
  config/               tuning constants and feature flags
  tests/                unit fixtures and deterministic scenarios
public/
  assets/               real sprite/audio files and asset manifests
```

### 13.2 Learning module contract

A module generates a validated Challenge with `promptId`, `subject`, `contentId`, instruction/audio reference, answer options, expected correct option IDs, support options, and evidence rules. It does not know about ship coordinates, particle emitters, or React components.

The game maps options to generic answer pods. On capture, it passes `choiceId` and support/input context back to the learning layer. The learning layer returns correctness and the next support state; progression separately grants rewards after a player-completed cycle.

For v1, each normal challenge has exactly one correct option. Future multi-select modules must explicitly change the contract; never infer multi-select from several matching strings.

### 13.3 States and invariants

```text
BOOT -> HANGAR -> PREFLIGHT -> INTRO -> ACTIVE -> LANDING -> RESULTS

ACTIVE substate:
  ANNOUNCE -> CHOICE -> FEEDBACK -> BURST -> ANNOUNCE
                 |          |
                 |          -> ASSIST -> FEEDBACK
                 -> ASSIST

RESCUE is an interruption of ACTIVE that preserves its unresolved prompt.
PAUSED preserves every active substate without advancing physics/time/audio.
```

One current prompt ID owns every answer pod and every speech callback. Entering a new prompt destroys the old pods and cancels old callbacks. Only CHOICE or ASSIST can accept an answer. Burst enemies must never be registered as answer objects.

During ASSIST, freeze harmful world motion and the mission clock while leaving supportive input active. During explicit pause/backgrounding, also suspend input and narration; on resume, replay the current prompt if its audio was interrupted. Use a reason-counted pause mechanism so closing a menu cannot resume a still-backgrounded game.

The mission clock and gameplay physics share a consistent paused state. Visual decorative tweening can continue on a pause menu only if it does not advance game state or violate reduced-motion settings.

### 13.4 Determinism and configuration

Inject a clock, RNG seed, audio provider, and repository into testable domain modules. Centralize tuning in a versioned config object. No magic numbers spread across scenes. Seeded tests should reproduce target selection, option positions, and reward outcomes.

Keep scene rendering out of learning unit tests. Avoid dependencies on a network service during ordinary play or automated tests. Use explicit audio mocks in tests, while marking real audio/device checks separately.

## 14. Art direction, assets, and reference limits

### 14.1 Visual language

Use richly colored arcade pixel art for the spacecraft and environment, with modern panels and large clean typography. Suggested base sprite sizes are 32/48/64 pixels for ships/pickups, 16/32 pixels for projectiles, and tiled background elements. These are source-art guidelines, not a requirement to render the text at low resolution.

Prioritize clear silhouettes, satisfying engine animation, enemy entry patterns, distinct weapon trails, and expressive particle bursts. Use no copyrighted Minecraft ships, sounds, textures, or copied commercial arcade sprites.

The answer label sits on an opaque, high-contrast panel with padding. Decorative trails appear behind, not across, the label. Animation may increase during the combat burst, never by making the answer text wobble unpredictably.

### 14.2 Minimum asset checklist for complete v1

Three hulls, at least two interchangeable wing sets, three engine trails, several paint palettes, three weapon visuals, three enemy silhouettes, three map background sets, answer-pod shell, neutral letter/number cards, shield/slow/magnet/nova icons, build-star pickup, two or more explosion animations, hit/rescue/launch animations, a small modern menu icon set, and complete sound effects/music/narration coverage for enabled content.

Use developer placeholder shapes only during the earliest functional spike. The first approved visual slice must contain at least one real animated pixel-art ship, readable pods, enemy motion, and satisfying effects. Do not present a colored rectangle prototype as the finished art direction.

Track every external asset's source and license. Record which assets are generated, commissioned, original, or third-party. References supplied with this package are not production sprite sheets or an audio source.

### 14.3 Included mood boards

The `references/` folder contains earlier generated concept images from this conversation. They illustrate atmosphere and possible layouts only. They intentionally do not override the decisions above.

Specific corrections to those images:

- The spelling image prints the target word; future independent spelling must hide it.
- Different answer colors must not reveal which option is correct.
- The word lists and progress percentages in the parent mockup are illustrative, not this child's data.
- The wide dashboard image is too information-dense for the child's active phone screen.
- The concept math ten-frame and decorative counters are not authoritative numerical content; compute all actual educational representations from validated data.
- Do not implement sentence/spelling screens just because they appear in an image.
- No word list or printed current answer appears in the desktop sidebar during independent recognition.

## 15. Performance and engineering quality targets

Target 60 frames per second on the actual test devices where practical, with graceful degradation to a readable, playable 30 rather than freezing. This is an implementation target, not a measured claim. Record devices, browser versions, observed frame timing, and limitations.

Pool frequently spawned projectiles/particles, cap particle counts, and reduce decorative effects before reducing text clarity or breaking the simulation. Keep audio/event queues bounded. Defer optional map art loading until it is needed, but preflight all selected mission assets before launch.

Use appropriate texture filtering for pixel art and high-resolution text. Do not force every layer through one low-resolution framebuffer if that blurs words. Resize the logical view consistently; convert pointer coordinates through the same scaling transform used for rendering.

No instruction, hint, or word selection depends on a tiny touch target, hover state, desktop-only keyboard action, or a disappearing toast. Display an intelligible loading/error view instead of a blank canvas when initialization fails.

## 16. Phased execution and release gates

### Milestone 0 - Platform, input, and audio spike

Build the TypeScript/Phaser/React shell; render a moving placeholder ship; demonstrate WASD and one-finger relative drag; play one recorded word and test a device TTS word; verify resize, background pause, and IndexedDB save/load. Establish matching engine APIs and actual device testing early.

**Gate:** A basic scene works in desktop, iOS Safari, and Android Chrome test sessions, or limitations are explicitly documented. No claims of complete mobile support from desktop emulation alone.

### Milestone 1 - Polished words-only vertical slice

Implement the seven starter words, parent paste/edit/deduplicate, audio preview, two-choice pods, protected answer phase, capture dwell, corrections, three shields, rescue, four-minute timer, one map, real pixel-art ship animation, and one satisfying powered burst. Persist events and idempotent Build Stars.

**Gate:** A full mission is enjoyable and legible; wrong choices cannot cascade into multiple shield losses; shooting cannot reveal the answer; new words require no code edits. Test with the parent before widening scope. Do not block this milestone on all customization assets.

### Milestone 2 - Visible persistence and content scheduling

Implement all weighting/review/cooldown rules, the progress rail, ship/part unlocks, hangar customization, word ages/priorities, event-based parent reporting, and content-only/full backup import/export. Add the second map and weapon as the first visible progression reward.

**Gate:** Reopening restores loadout and word history; re-pasting does not reset age; reward duplication tests pass; backup restores including user audio. Tuning evidence and caveats appear in the parent report.

### Milestone 3 - Three-subject release candidate

Add verified letter-sound content, bounded math generation, subject blocks/toggles, per-skill evidence, the third map, and remaining v1 powers/loadouts. Implement reduced effects, audio capability gates, and assistance-aware scoring across all modules.

**Gate:** Disabled subjects never spawn; invalid/ambiguous phonics options are rejected; arithmetic never leaves the configured domain; turning help on cannot inflate independent accuracy.

### Milestone 4 - Interactive ship building and progression

Add multi-profile management and parent session reporting. Creating, selecting, renaming, and resetting one child's profile cannot modify another child's data. Give parents explicit controls to reset selected evidence/collection categories or set collection counts for the selected profile. Reports distinguish new-word learning from familiar-word reinforcement and show right/wrong attempts, modeled/assisted completions, missions played, elapsed session time, and menu versus mission time. Preserve profile identity for existing single-profile saves during migration.

Separate the reward tracks. Rename Build Stars to **Adventure Stars** in child-facing UI and award them for completed learning questions. Their unlock sequence alternates among maps, weapon upgrades and burst abilities. Add **Salvage**, earned only in a between-mission arcade activity by shooting alien ships; Salvage unlocks cosmetic parts such as hulls, wings, paint, exhaust and decals. Show progress and earned/unlocked items plainly. Never randomly drop cosmetics, grant Adventure Stars for combat, let either reward affect learning evidence, or take permanent rewards away.

Make **Build your ship** a standalone page. Keep the ship centered with its part sections arranged around it. Every choice has a clear preview image of the resulting change, with locked and owned states and the unlock requirement shown. Adapt current art where it cleanly shows a part; create matching original vector/pixel-art thumbnails for hull, wing, weapon-pattern and other part choices that cannot be represented clearly from existing assets. Selection of an owned item updates the assembled ship and saves immediately; show save/retry status. Keep engine, weapon and burst previews useful and continuous, with calmer motion under reduced-effects settings. Make the page usable on narrow touch screens without overlapping the ship or hiding controls.

Keep reward thresholds configurable and compatible with existing saves. On migration, preserve prior Build Stars as Adventure Stars, already-owned equipment, outfits and map access. Parents can adjust profile collection counts in the parent area. Show separate visual progress toward the next Adventure Star upgrade and the next Salvage cosmetic, including a preview of the reward. Exact pacing should be tuned with the parent.

The current Milestone 4 prototype uses the earlier star-based catalog and combat session points; that implementation is not the final reward design. The new Adventure Star/Salvage tracks and profile migration above supersede the initial curve in section 8.1. Inventory progression version 2 and prior unlocks must remain recoverable when the new tracks are introduced. Thresholds remain playtest tuning, not validated pacing.

Add more weapon patterns and corresponding combat formations/enemy varieties, including differently moving ships and clearly telegraphed enemy projectiles. Larger weapons provide larger waves and more arcade point opportunities, without harder learning questions or damage during unresolved choices. Unlock longer post-answer combat phases through session progression: each play session begins at four seconds, then each completed mission advances one second up to nine seconds after five completed missions. Spelling adds its two-second transition bonus. Retain progression between missions in the existing tab play session, with the deliberate New play session control resetting only temporary arcade progress.

Keep permanent **Adventure Stars** from player-completed learning questions distinct from **Salvage** earned by shooting in the between-mission arcade activity. Combat score is never independent learning evidence. Show both tracks simply in the UI and implement bounded, idempotent awards; do not permit combat-only farming of learning credit. Wrong answers, rescue and early finish retain permanent rewards. Weapons and longer combat cannot reveal, remove or automatically collect any word/letter/number choice.

**Implementation slices:** multi-profile storage and scoped parent controls; session reporting and time accounting; Adventure Star/Salvage ledgers and between-mission arcade activity; compatible progression migration; standalone visual builder and part art; remaining session/combat upgrades. Complete and verify each slice before adding the next.

**Gate:** Fresh and migrated profiles retain the right history, owned parts, stars/salvage and outfit; reset/count adjustment affects only the selected profile and requested categories; reports distinguish new/reinforced and independent/assisted outcomes and account separately for menu and mission time; visual selections persist without an Equip button; locked rewards and separate reward tracks are intelligible on desktop/touch; each part has an accurate image preview; effects respect reduced-effects settings; arcade salvage is awarded only between missions and never duplicates; retries/collisions cannot duplicate Adventure Star grants; the parent validates pacing and encouragement.

### Milestone 5 - PWA/offline and release verification

Complete caching, home-screen guidance, interruption recovery, local-save resilience, migrations, performance work, physical device tests, and asset/license review. Cache updates wait until the hangar and never hot-swap code/assets in the middle of a mission.

**Gate:** The final test matrix below passes where claimed. Record missing physical device tests or audio gaps honestly. Do not label the release offline-ready while selected sounds depend on an unavailable service.

## 17. Sentence and spelling modules

### 17.1 Sentence missions

Add a dedicated parent sentence list. Use approved homework text and taught words/patterns, rather than assuming the seven initial words can form useful sentences alone.

A future docking screen can show `The kids see a black rug.` only after `the`, `see`, and `a` have also been approved. Ask a simple meaning question or let the player rebuild the sentence from chunks. A read-aloud help button is available, but after using it the activity is listening-supported comprehension, not independently observed reading.

Do not use device speech recognition to claim the child read a sentence correctly. Reading aloud can be practiced with an adult; automated oral grading is a separate future project.

### 17.2 Spelling missions: current keyboard slice

Speak the target while hiding its spelling. The current slice uses keyboard entry, with a correct prefix echoed as letters are typed. Start with the existing active word list and approved whole-word audio; no separate spelling list, synthesized letter names or phoneme assets are required. A one-word list can support independent spelling even though recognition with that list is teaching-only. For `ship`, spelling has four letters; do not label four letter slots as four phonemes.

Allow 25 seconds for the first letter after prompt audio finishes (15 seconds plus 10 seconds to transition to typing). Each letter or punctuation press resets the next-letter timer to 15 seconds, including incorrect attempts. Backspace, non-character keys and held-key repeats do not reset it. Punctuation must be typed when present. A timeout retry gets 25 seconds when no letters are retained, or 15 seconds when continuing a retained prefix. Wrong letters play a soft error tone respecting Effects volume, do not advance the prefix and cost no shields. Backspace removes the last accepted character. Replay alone never reveals the word or changes assistance; Help shows the full word and records modeled/copy completion when the player types it. Timed-out attempts offer a fresh timed retry with retained letters and supported evidence. Saving and prompt audio must finish before input resumes. One complete word grants one idempotent Adventure Star, shield restoration and a power charge, followed by the configured post-answer battle plus two extra seconds to transition back to flying. Partial letters and expired time cannot award stars or consume another question slot.

Keep spelling history separate from recognition history, even though both reference the same word ID. Save correct prefixes, wrong-letter and timeout counts with spelling decisions and expose them in parent subject/session reports. Never advance recognition readiness from spelling. While typing, R and WASD are letters and Shift can make capitals; Replay uses its button or Alt+R, Escape pauses, and combat restores ordinary flight controls. Reject bulk paste/drop and held-key repeats. First introduce later falling-letter or segment/chunk mechanics only after this keyboard slice is playable; those mechanics are not part of the current request.

### 17.3 Other later extensions

Optional traditional arcade mode, more maps, native app packaging, and actual cross-device sync can follow after the first game works. They are not prerequisites for a useful family release.

## 18. Acceptance test matrix

Automated tests should be deterministic where possible. Mark each item Automated, Manual, Both, or Not yet verified in the implementation report.

### Content and scheduling

- Importing `Class, black, plug, what, put, black, rug, kids` creates seven unique words.
- Re-importing `black` preserves its ID, introduction date, and events.
- Focus changes selection weight; Paused prevents target and distractor appearance.
- Clock-injected tests confirm the 7-day and 21-day recency boundaries.
- With equal factors, raw new/old weights have the required 6:1 ratio; random trials are not expected to have exact per-mission counts.
- Reservation slots select older eligible content, and sparse pools relax cooldown without an infinite loop.
- A retry is not a fresh scheduler target or a second reward opportunity.
- A distractor exposure does not increment target practice.
- One-word and zero-word configurations use their specified safe paths.

### Choice integrity and learning evidence

- The actual target string is absent from the independent prompt banner/sidebar and accessible prompt name.
- No unresolved pod reacts differently to a laser, shield, magnet, nova, or shot because it is correct.
- Option colors and positions are independent of correctness; repeated seeds exercise all lanes.
- Correctness is evaluated once even when multiple collisions fire in one frame.
- No answer/hint/first-choice state leaks between consecutive prompt IDs.
- Hint/model/corrective retry cannot become an independent success.
- First wrong selection remains in evidence after guided completion.
- No response, skip, or mission end does not become an incorrect answer.
- A phonics item without approved audio cannot launch as a sound question.
- A sound question cannot have two equivalent correct graphemes under a single-answer contract.
- `put` cannot be auto-assigned to short-u practice based only on its letter `u`.

### Math

- Exhaustively generate all allowed integer pairs for both operations and validate operand/result bounds.
- Addition contains 66 ordered `(a,b)` facts within 0-10; subtraction contains 66 nonnegative ordered facts.
- Include zero cases and boundary answers 0 and 10.
- Distractor numbers are distinct and bounded, and exactly one option is correct.
- A seven-item visual hint really shows seven items; ten-frames never have inconsistent counts.
- Turning on a revealing visual support changes assistance evidence, not the arithmetic answer.

### Timing, controls, and game rules

- Active duration is 240 seconds within one render-frame tolerance; pause/help/background time is excluded.
- Landing does not penalize an unresolved question or begin a new one.
- A rescue preserves current prompt, stars, and unlocked parts.
- One wrong prompt cannot cause several shield deductions through repeated overlap.
- Touch drag has correct coordinates after resize and never scrolls the game page.
- Touching UI does not simultaneously select/move the ship.
- All functions necessary for a mobile mission are available without a keyboard.
- Typing in the parent editor does not control gameplay.
- A delayed/cancelled speech callback cannot advance a later question.

### Persistence, PWA, and privacy

- Reload retains content, settings, inventory, and evidence.
- The same prompt cannot grant two Build Stars across retries/reloads.
- A quota/write failure surfaces a warning and preserves unsaved edits for retry.
- Full backup round-trips imported audio and progression; invalid versions/archives fail safely.
- Content-only import does not wipe the child's ship progression.
- The app makes no analytics or hidden speech-service requests during recorded-audio play.
- First-load, cached reload, airplane-mode launch, and a custom-word audio gap are tested separately.
- A service-worker update does not interrupt an active session.
- New schema migration preserves a representative older save fixture.

### Visual and physical-device checks

- Test a small phone, a larger phone, a tablet, and desktop; record their actual viewport/device/browser details.
- Answer labels remain at the intended real CSS size with no clipping or accidental answer hints.
- iOS home-screen and Safari launches, audio interruption, and safe areas are checked on hardware.
- Android touch, back navigation, audio resume, and offline behavior are checked on hardware.
- Reduced-effects settings actually reduce shake/particles and persist.
- No enemy/explosion obscures a currently readable answer label.
- Ship customization and next-unlock progress are clearly visible without opening the parent report.

Playwright device emulation adjusts properties such as viewport, user agent, and touch support. It is useful automation, not proof of behavior on a physical iPhone or Android device. [S9]

## 19. Required Codex deliverables

Deliver a repository with source, real included assets or clearly documented external asset requirements, pinned dependency lockfile, starter content, a README with installation/development/build/test/deployment steps, tests, and an implementation status report mapped to the milestones.

The finished project must expose working equivalents of development, production build, typecheck, unit test, and browser test commands. Document exact commands in its README rather than assuming a script exists.

The implementation report must distinguish implemented/tested, implemented/unverified, and not implemented. Include device evidence, asset/audio gaps, known limitations, and any deviations from this design. Do not say a native app, cloud sync, oral-reading assessment, or offline speech feature exists merely because its architecture was considered.

Build the first milestone fully, then expand. Avoid stubbing every planned feature while leaving the core collect-and-blast loop unfinished. No additional product questions are required to start; use the explicit defaults here and document minor implementation choices.

## 20. Sources and verification notes

The following sources support platform constraints and the limited educational facts above. Gameplay numbers, reward thresholds, module allocation, and scheduler weights are original design choices and require playtesting. Source content was checked October 10, 2026; package and platform information may change after that date.

- **[S1] Phaser, official stable download.** Phaser 4.2.1 and release date. `https://phaser.io/download/release/v4.2.1`
- **[S2] Capacitor, official documentation.** Web-first native runtime and later packaging option. `https://capacitorjs.com/docs`
- **[S3] MDN, Using Service Workers.** Secure-context deployment and explicit asset caching. `https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers`
- **[S4] MDN, SpeechSynthesisVoice.localService, and SpeechSynthesis.** Device voice selection, local/remote distinction, and speech lifecycle. `https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService` and `https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis`
- **[S5] WebKit, Updates to Storage Policy.** Best-effort/persistent storage, quotas, and eviction. `https://webkit.org/blog/14403/updates-to-storage-policy/`
- **[S6] Institute of Education Sciences / What Works Clearinghouse, Foundational Skills to Support Reading for Understanding in Kindergarten Through 3rd Grade.** Letter-sound connections, decoding, and connected-text practice. `https://ies.ed.gov/ncee/WWC/PracticeGuide/21`
- **[S7] Cambridge Dictionary, pronunciation of put.** Vowel and sound-by-sound pronunciation. `https://dictionary.cambridge.org/pronunciation/english/put`
- **[S8] MDN, Web Audio API best practices.** User-gesture audio startup and user controls. `https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices`
- **[S9] Playwright, Emulation.** Scope of emulated device properties. `https://playwright.dev/docs/emulation`
