# WordShip

A family arcade learning game built with TypeScript, Phaser 4.2.1, React, and Vite. The first development build is a **platform and flight check**, following Milestone 0 of [the game design](Wordship_Game_Design.md). Word missions are not implemented yet.

## Run locally

Install **Node.js 24 LTS, version 24.20.0 or newer in the 24.x line**. npm is included. Git, Node.js, npm, project dependencies, and the Chromium test browser were installed during initial setup on this computer. Reopen your terminal after installing Node.js so Windows picks up its PATH changes.

From this folder:

```powershell
npm ci
npm run dev
```

`npm ci` installs the exact versions in `package-lock.json`; it is useful for a fresh checkout. Dependencies are already installed on the initial development computer, so you can start with `npm run dev`. Open the Local URL printed by Vite, normally `http://localhost:5173`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` without changing the machine execution policy.

Launch the flight check and tap/click the flight area. Use WASD, arrows, or relative drag to steer. Escape or Pause flight pauses; Finish check returns to the ship preview. The flight scene pauses when it loses focus or the tab is backgrounded. Resume does not override a separate focus/background pause.

Preview the saved “class” sample or choose a device voice. Remote voices require explicit consent. Save a nickname and audio settings, then reload to check the local save. The seven starter words are imported once with introduction dates assigned on first load.

## Installed packages

| Package | Purpose |
| --- | --- |
| Phaser 4.2.1 | Game rendering and input; engine version pinned by the design. |
| React and React DOM | Menus and accessible HTML controls. |
| idb | Typed IndexedDB access for local saves. |
| TypeScript | Strict type checking. |
| Vite and its React plugin | Local development server and production build. |
| Vitest and fake-indexeddb | Deterministic unit tests, including saved data. |
| Playwright | Browser workflow tests. Its Chromium browser is a separate test download. |

Every direct package is pinned exactly. `package-lock.json` records the resolved dependency tree. No backend, paid API, provider key, or native phone SDK is required for this phase.

## Verification commands

```powershell
npm run typecheck
npm test
npm run build
npm run test:e2e
```

On a fresh computer, install the test browser before `test:e2e`:

```powershell
npx playwright install chromium
```

The browser tests start and stop their own local server on port 4173. They cover desktop Chromium and Chromium with Pixel 7 touch/viewport emulation. Neither is a physical-device test or an actual Safari test.

To inspect the production build:

```powershell
npm run build
npm run preview
```

For a phone on the same trusted network, `npm run dev -- --host 0.0.0.0` exposes the dev server at the printed network URL. Windows Firewall may need to allow it on your private network. This is a development check; HTTPS and offline/PWA work come later. Opening `index.html` directly with `file://` is unsupported.

## Source and design

- `Wordship_Game_Design.md`: authoritative full specification supplied by the user.
- `CODEX_START_HERE.md`: implementation instructions and critical constraints.
- `default-config.json`: supplied engine, display, gameplay, and progression defaults.
- `starter-content.json`: seven homework words, provisional disabled phonics items, and math bounds.
- `src/app/`: React shell and styles.
- `src/game/`: Phaser flight scene and lifecycle bridge.
- `src/platform/`: steering and reason-based active-time tracking.
- `src/audio/`: cancellable audio preview and device voice consent.
- `src/storage/`: IndexedDB initialization and local profile persistence.
- `tests/browser/`: desktop and touch browser workflows.
- `public/assets/audio/`: synthesized sample and provenance manifest.
- `references/`: supplied generated mood boards, not production assets or gameplay rules.
- `IMPLEMENTATION_STATUS.md`: actual verification and remaining work.

The initial import had mismatched filenames. File contents were preserved and moved to their matching paths. The original `WORDSHIP_DESIGN.md` contained starter JSON; the user then supplied `Wordship_Game_Design.md`, which is now the authority.

## Git workflow

Each completed development round receives a descriptive local Git commit. **The user manages pushes.** Use `git log --oneline` to review commits and `git push` when ready.

## Current limits

The flight ship and effects are original procedural placeholders for Milestone 0. The saved sample was synthesized locally with Microsoft David Desktop and is labeled as awaiting parent review; it is not a verified phonics clip or a human-recorded starter pack. Device speech depends on the browser's available voices and still needs an audible real-device check.

This build has no scored word mission, parent word editor, progression, PWA cache, full backup, or cloud sync. Browser storage is local and can be cleared. Do not treat this build as a complete game or as offline-ready. These features follow the design's staged milestones.
