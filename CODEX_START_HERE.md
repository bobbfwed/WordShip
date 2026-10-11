# Start here: Wordship implementation

Read `Wordship_Game_Design.md` before writing code. It is the authority for gameplay, learning evidence, architecture, and acceptance criteria. `default-config.json` and `starter-content.json` are design seed data, not an existing app. The images in `references/` are mood boards, not production assets or authoritative mechanics.

## Copyable first instruction for Codex

> Implement Wordship according to Wordship_Game_Design.md. Use TypeScript, Phaser 4.2.1, Vite, a React menu/parent interface, and local IndexedDB persistence. Begin with Milestone 0 and the complete words-only Milestone 1; do not implement every future feature as empty placeholders. Read the supplied defaults and starter content. Establish a working desktop and mobile input/audio path, then produce one polished four-minute word-collection mission with real pixel-art presentation, stable readable choices, protected answer pods, shield/rescue behavior, and satisfying post-answer combat. Add the parent paste/edit workflow and persist learning events plus idempotent Build Stars. Use injected clocks and seeded random selection for tests. Record what was actually tested, especially physical-device and audio limitations. Do not add cloud accounts, app-store packaging, runtime AI, voice grading, sentences, or spelling to v1. Use the documented defaults without reopening product decisions.

## Important implementation constraints

Parent playtesting overrides the original four-minute tuning: default to three minutes, with a saved parent setting of 1–5 active minutes. Fire lasers only in the post-answer drone combat phase. Destroying drones currently gives effects only; completed words grant stars, shield restoration, and power charges.

Parent speech-speed tuning: use 75% speed for new-word teaching, Help/models, corrections, and Replay. Keep ordinary prompts, confirmations, and page narration at normal speed. Replay alone must preserve independent evidence and keep the answer hidden; Help reveals the model and records assistance. Preserve pitch for slowed recordings and the selected rate after interruptions.

Parent reading-access requirements also override recording-first audio: the hangar's selected device voice applies to all page and mission speech, including words previously approved with recordings or another voice. New/unreviewed words still require approval; remote voices require consent. Read screen titles and hovered/focused labels, with a saved toggle on every screen. Page reading must yield to required prompts. Candidate-word reading counts as help without revealing the target; page narration pauses active play. The page toggle must not mute required word prompts.

Word choices descend from the top, and the ship collects them. Unresolved answer pods are immune to every weapon and do not reveal correctness. After a correct collection, remaining labels disappear and those pods become destructible scrap drones. Weapons must never solve a recognition question by revealing or auto-selecting the answer.

Wrong choices cost at most one shield per question, then offer support. Zero shields triggers a safe rescue, not a mission restart. Help and guided practice earn participation rewards but do not count as independent accuracy. Permanent parts are never lost.

New words must be favored as targets, not only as decoys. Pasting an existing word preserves age/history; explicit Focus changes its weight. The seven provided words are class, black, plug, what, put, rug, and kids.

Use actual approved phoneme recordings before enabling the phonics subject. No such clips are present in this handoff. Do not fabricate working speech through placeholder beeps, hard-coded nonexistent paths, or generic TTS letter names. Whole-word TTS is allowed after device/parent preview, with honest offline limits.

## How to report work

Routine browser verification uses `npm run test:e2e`, excluding voice/audio-specific tests tagged `@audio`. Use `npm run test:e2e:audio` when voice/audio behavior changes or the parent requests those checks. Run `npm run test:e2e:full` only for an explicitly requested full regression, such as before a key release. Keep all fast unit tests in `npm test`. State which browser suite ran; routine success is not voice/audio verification.

For each milestone, give changed files, actual run/test commands, test results, and remaining limitations. Distinguish a build passing from a real phone test passing. Do not call the game complete while core features are stubs or art/audio is missing. The parent should receive a runnable project and an honest status report, not screenshots alone.

After the first slice is validated, follow Milestones 2-4 to add scheduling/progression, basic phonics/math with subject toggles, additional maps/loadouts, and PWA/offline hardening. Keep sentence and spelling modules deferred.

Milestone 2 implementation includes word scheduling/review evidence, permanent customization through the 45-star Comet hull, Ice Ring/twin cannon, confusion reporting, and content-only JSON/full ZIP backup import/export. Parent playtesting and physical-device verification are deferred at the parent's request. Continue to Milestone 3: subject blocks/toggles, bounded math, reviewed phonics upload/approval, remaining maps/loadouts and assistance-aware evidence. Phonics must stay gated until actual reviewed phoneme recordings are provided; never generate phonemes with generic TTS.
