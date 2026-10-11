# Wordship - Codex design handoff

This package contains the design for a family educational arcade game, not a playable application.

## Handoff status

The imported files had mismatched names. Their original contents have been preserved and moved to the matching Markdown, JSON, and `references/` paths. Both JSON files now parse correctly and the seven starter words are present.

**The full `WORDSHIP_DESIGN.md` specification was not supplied.** The original file with that name contained the starter JSON. Until the specification is restored, use `CODEX_START_HERE.md` and the supplied defaults for development setup and platform checks; do not claim that the full gameplay acceptance criteria have been implemented or validated.

## Contents

- `WORDSHIP_DESIGN.md`: authoritative product, gameplay, learning, technical, and testing specification.
- `CODEX_START_HERE.md`: a copyable implementation instruction and critical constraints.
- `starter-content.json`: seven deduplicated homework words, provisional sound content requiring approval/audio, and math bounds.
- `default-config.json`: explicit starting tuning values, subject timing, scheduler weights, and progression thresholds.
- `references/`: three earlier generated mockups from the conversation, for appearance/layout inspiration only.

## Recommended first step

Place this folder in the Codex working project and begin with `CODEX_START_HERE.md`. Implement the platform spike and words-only vertical slice before adding the other subjects. The complete first release includes words, phonics, and math; sentence reading and spelling are later modules.

## Key decisions

TypeScript + Phaser 4.2.1; web/PWA delivery; four-minute active missions; 1990s pixel-art gameplay with modern readable menus; permanent customizable ships/weapons; independent local saves with manual backup; parent-pasted weekly words with editable age and priority.

## What is not included

No game source code, compiled app, audio recordings, production sprite sheets, hosting account, native package, or working cloud service is included. The JSON files specify intended data and defaults; they are not executable gameplay. The generated mockups contain illustrative words, counters, colors, and future-mode concepts that must not be copied as educational rules or as the child's real progress.

## Reference images

`pixel-arcade-mobile-concept.png` best illustrates the pixel-art direction, but shows deferred spelling/math concepts rather than an implemented screen. `parent-dashboard-concept.png` illustrates parent content management. `desktop-layout-concept.png` illustrates a central portrait field with side space; its density and printed word lists are inappropriate for independent-question gameplay. Follow the correction notes in the main design.

## Validation scope

The handoff was checked for valid JSON, the seven-word deduplicated seed, consistent four-minute subject timings, bounded arithmetic facts, referenced file existence, and package integrity. No application/device tests could be performed because implementation has not begun. Package checks are not evidence that gameplay, learning outcomes, audio, or browser compatibility has been validated.
