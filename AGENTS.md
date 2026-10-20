# WordShip project instructions

- Commit every completed round of changes with a descriptive Git commit message.
- The user manages pushes. Do not push unless explicitly requested.
- After each completed and tested round, deploy the current app to Firebase project `wordship-91` automatically, without asking again. Deploy Hosting for app changes; include Firestore rules/indexes when those files changed and passed their required checks. Always use the explicit project ID. This authorization remains in effect until the user changes it; Git pushes remain user-managed.
- When delegating implementation, primarily use Luna sub-agents. Sol must perform the final integration and code review before reporting completion.
- Read `Wordship_Game_Design.md`, `CODEX_START_HERE.md`, and the supplied JSON before development. The full design is the implementation authority.
- Begin with Milestone 0 (platform/input/audio) and then the complete words-only Milestone 1. Do not scaffold every future feature.
- Use TypeScript, Phaser 4.2.1, Vite, React menus, and local IndexedDB persistence.
- Reference images are mood boards, not gameplay rules or production assets.
- Report the commands actually run, their results, and untested physical-device/audio behavior.
- Routine browser verification uses `npm run test:e2e`, which excludes tests tagged `@audio`. Run `npm run test:e2e:audio` when changing voice/audio behavior or when explicitly requested. Run `npm run test:e2e:full` only when a full regression is explicitly requested, such as before a key release. Keep the inexpensive audio unit tests in `npm test`; do not claim the routine browser suite verified voice/audio behavior.
