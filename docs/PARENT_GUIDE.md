# WordShip parent guide

This guide explains in detail how WordShip works and what each parent control does. For a short introduction, see the [README](../README.md).

## The hangar and menus

The child hangar fills one screen: the equipped ship sits above the large **Play** and **Build** buttons. **Activities** opens Flight check and Salvage Run, and **Collection** shows both reward tracks. The top-right icons open page-reading controls, **App** settings and the **Parent area**. The whole app stays in a centered portrait frame on computers, tablets and phones. Child menus fit without scrolling; Parent content scrolls inside the frame with Back to hangar pinned above it.

The Android or browser Back button returns menus to the hangar and pauses active play; the Home and Finish controls still exit on purpose. Reloading the page returns to the hangar.

## Getting ready for the first mission

1. Hold the top-right **Parent area** button for three seconds (mouse, touch, Space or Enter). In **Device and pilot settings**, open **Device voice, sample and app settings** to hear the narrator sample, pick a backup device voice if you like, and set the pilot nickname.
2. Under **Controls and sound**, preview the mission cues if you like, and save parent settings. **Precision controls** let a tap or click collect a word; otherwise the child steers directly.
3. Paste words and choose **Add previewed words**. The new words are saved and read aloud. Words are approved by default. Each word row has **Preview**; choose the word itself for its settings or to flag a pronunciation for review. Flagged words can be previewed and approved directly on the row.
4. Check **Mission readiness on this device** in the Parent area, then return to the hangar and choose **Play**, **Words** and **Start mission**. Every active, unpaused word needs usable approved audio and a narration volume above zero.

## Parent area and play lock

The Parent area starts with eight collapsed sections that fit on one screen. One section opens at a time and its header stays reachable while scrolling. Draft settings stay intact when switching sections.

On phones, **tap the Parent icon once, then tap the padlock below it** to set and confirm a four-digit play lock. Holding Parent for three seconds still opens the Parent area. More lock options and Android screen-pinning help are in **Device and pilot settings**. Unlock with your code or **Forgot code?**; attempts are unlimited and the game lock expires after one hour. Android screen pinning is separate and needs the phone's own unpin steps. See [the Parent menu verification](PARENT_MENU_TEST_REPORT.md) and [battle and lock details](BATTLE_LOCK_TEST_REPORT.md).

## Missions

Missions end after a chosen number of questions, with no overall time limit. Under **Mission subjects**, parents set question counts, add and remove blocks and move them earlier or later, then save parent settings. The starting mix is six Words, two Sounds and four Math questions; single-subject modes use only their matching blocks. The screen before launch shows the order and an approximate length. Wrong choices retry the same question. Disabled subjects are skipped; if some content is missing, the parent must choose to continue with the subjects that are available.

After **Play → Mixed**, the **Include Words**, **Include Sounds**, **Include Math** and **Include Spelling** checkboxes choose subjects for this mission. **All** restores the configured selection, and the subject tiles still launch one subject.

## Flying and collecting words

Steer with WASD, the arrow keys, or by dragging on a touch screen. Hold the ship on a word for 200 ms to collect it. New words are taught alone, then come back with two choices, three after one independent success and four after two. Wrong-answer choices come from words already taught, so short lists can show fewer choices. Later questions keep the target word out of the banner.

**Replay** (`R`) repeats the audio. **Help** shows the answer and records that help was given. Pause (`Esc`) and **Finish now** are always available. Use a portrait phone or a tall enough window; if the play area is too small to keep words legible, the mission pauses until there is more room.

New-word teaching, **Help**, corrections and **Replay** use **75% speech speed**; ordinary prompts and page reading keep normal speed. Recordings slow down without changing pitch. Actual pacing can vary by voice and browser.

## Rewards and battles

Each completed question earns one permanent **Adventure Star**, restores one shield (up to three) and adds a power charge. A wrong choice costs at most one shield per question, and a rescue restores shields instead of ending the game. After each collected answer, the labels disappear and a short drone battle starts. These battles last **four seconds**, plus one second per mission already played in the current play session, up to **nine seconds**; spelling adds two seconds. Pauses stop the battle clock, and **New play session** resets it.

The last question leads into renewed enemy waves and a larger boss. Automatic landing waits for victory and ten safe seconds to collect gold Salvage; **Finish now** remains available. Results do not start another mission automatically.

A full power meter queues a **Pulse** during a question; Power, Shift or right-click activates it in combat. Pulses cost three charges and cannot change answers or earn learning credit. Parents can turn combat screen shake off separately; reduced effects and the system's reduced-motion setting also turn it off.

## Salvage Run, Flight check and the ship builder

**Salvage Run** and the untimed **Flight check** are under **Activities**. In Salvage Run, the equipped weapon fires automatically and destroyed alien ships award **Salvage**, which unlocks cosmetic ship parts.

There are two separate reward tracks. Adventure Stars unlock 45 weapons, maps and Pulse rewards in order; Salvage unlocks 98 hulls, wings, palettes, trails, canopies and nozzles. Nine starter items are always available. The target is roughly one unlock per 3–4 minutes of real play, with no reward for elapsed time. See [unlock migration and tuning](EXPANDED_UNLOCK_MIGRATION.md).

Open **Build** from the hangar to customize the ship. The builder shows one of 11 part categories at a time, including locked previews and what they cost. Swipe the carousel or use the keyboard to browse parts. Choices save immediately. All hulls share the same hitbox and steering, so the ship's look never changes difficulty. Missions keep the outfit the ship launched with; newly earned parts are available after returning home.

## Math

Choose **Math** for addition and subtraction with four answer choices. Parent settings choose 0–10 (default) or 0–5 and which operations to use. **Counting visuals** start on: blue circles and green diamonds show addition, and crossed-out red shapes show subtraction. These aids count as guided practice; turn them off for independent mental arithmetic. Help shows the result and a ten-frame.

## Letter sounds

For **Sounds**, open **Reviewed letter sounds** in the Parent area, upload a real phoneme clip under 5 MB, confirm all valid letters, preview, then approve. No phoneme recordings come with the game, and the proposed sounds start disabled. Check stop consonants for an added vowel, and check vowels against how your child is taught. A device voice can speak instructions but never replaces a phoneme clip. See the [phonics checklist](PHONICS_CONTENT_CHECKLIST.md).

## Spelling

To add **Spelling**, enable it under **Mission subjects**, add a question block, choose **Spelling** as its subject, set its count and position, then **Save parent settings**. It uses the same word list.

The child listens, then types the word one letter at a time. Only correct letters appear; a wrong letter plays a soft tone and keeps the correct part. The first letter has **25 seconds**, starting after the prompt finishes; each key press resets the next-letter timer to **15 seconds**. When time runs out, **Try this word again** starts another attempt on the same word. A completed word earns one Adventure Star; mistakes and timeouts cost no shields. During spelling, use the Replay button or **Alt+R** to replay and **Esc** to pause. Tap the spelling box to open a phone keyboard. Paste and keyboard suggestions are not accepted.

## How words are chosen and reviewed

The word scheduler combines how long ago a word was added, its parent priority, recent first-choice difficulty and due reviews. Every fifth new target reserves a word at least seven days old when one is available. Recent targets are avoided where the list allows it.

In the Parent area, each word shows **New**, **Practicing** or **Ready for review**, with its weighting, help and teaching counts, last practice date and review date. A word is ready after five correct in its last six first choices, across three missions and two days. Reviews follow 1, 3, 7, then repeating 14-day intervals. Only an independent correct first choice on a due review moves the interval forward; a wrong due review returns the word to practice. These rules guide how often words come up; they are not a mastery assessment.

Word details also show the most common wrong choices and how often the prompt was replayed.

## Profiles and reports

Each child profile keeps its own words, audio, learning history, ship collection and session reports. Parents can see menu, mission and Salvage Run time, missions played, new words, review practice and right/wrong attempts, then reset selected progress or adjust collection totals for each profile. Session reports show compact date, time and length rows; open a row for its details. **Practice pace** shows active mission time and an estimate for the next Star reward. See [the pacing and navigation checks](PACING_NAVIGATION_TEST_REPORT.md).

Under **Child profiles and progress → Profile image**, choose from six pixel-style shapes, eight colors and the letters A–Z, or upload a custom image. Custom images must be static **PNG, 128 × 128 pixels, up to 128 KB**.

## Voices and page reading

WordShip has its own narrator voice, recorded ahead of time, so it sounds the same on a computer, a Samsung phone or any other device. The narrator says over 1,500 early-reader words, every mission instruction (“Find,” “Spell,” “Let’s try that one again,” “Let’s learn”), every math question and the main screen titles. Words with two readings use the one early readers meet first (“live” as in “I live here”).

The **Backup device voice** (under **Parent area → Device and pilot settings**, and next to the word list) only says words you add that are not in the narrator’s library, plus screen labels the narrator has no recording for. **Automatic** picks a local English voice on each device, and a voice saved on another device falls back to the local one. A remote (online) voice needs consent before it is used. A whole-word recording you upload and approve plays instead of the narrator for that word. Each word row shows which source it uses: **WordShip voice**, **Your recording** or **Device voice**.

Child screens have speaker and replay icons at the top right (**Page speech: On/Off** and **Hear title**). Titles are read on arrival and labels after a short hover or focus. Answer choices are never read on hover, so the child must listen to the prompt. The Parent area stays silent.

## Backups and moving to another device

In the Parent area, **Backups and manual transfer** exports a **word-list JSON** or a **full backup ZIP**. A word-list file previews new words and conflicts before merging. A full backup includes the profile picture, history, rewards and uploaded recordings; check **Replace the selected profile with this backup** to restore it. Every backup is checked before anything is written, and a failed restore leaves the old save intact. Limits are 5 MB for a word-list file, 100 MB for a full backup and 5 MB per recording.

## Cloud sync

A parent can optionally sign in with Google under **Parent area → Cloud sync** to keep progress in step across devices. Without sign-in, everything stays in the browser on that device. Uploaded audio, nicknames, profile images and voice consent stay on the device even with sync turned on. See [save and sync behavior](SYNC_BEHAVIOR.md).

## App updates

Open the top-right gear, then **App**, to see installation status and **Check for updates**. When an update is ready, choose **Apply update** while no mission is running. If a save fails to load at startup, the app shows **Try again** and keeps play and parent editing closed until the save opens; App settings stay available for updating.
