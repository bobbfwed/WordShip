# Mobile build and test report

## Automated setup

Environment inspected on October 15, 2026:

- Node: `v24.20.0`.
- `npm.cmd --version`: `11.19.0`.
- `npx.cmd playwright --version`: `1.64.0`.
- Playwright Chromium and headless Chromium are present. Playwright WebKit and Firefox are not installed.
- Desktop Chrome and Edge are installed.
- `adb` was not found on `PATH`; `ANDROID_HOME` and `ANDROID_SDK_ROOT` are unset. No attached Android device was verified.
- PowerShell blocks `npm.ps1` and `npx.ps1` under the current execution policy. The `.cmd` entry points work.

The dedicated mobile project provides small Android, iPhone-shaped Chromium and tablet emulation. It adds an iPhone WebKit project only when its browser executable already exists. Its tests cover mobile hangar/builder overflow and touch target sizing, touch steering and UI interaction, background pause/resume, and spelling input through browser keyboard/input events. The spelling fixture uses a mocked local voice, so it checks the input state flow rather than audible output.

## Commands and results

| Command | Result |
| --- | --- |
| `node --version` | `v24.20.0` |
| `npm.cmd --version` | `11.19.0` |
| `npx.cmd playwright --version` | `Version 1.64.0` |
| Physical-device inspection | No `adb`, Android SDK variables, or installed Playwright WebKit found. |
| `npm.cmd run mobile:build` | Passed: typecheck and Vite production build completed; wrote `dist/wordship-mobile.zip` with 409 generated files (1774 KiB). Vite printed existing chunk-size and Firebase dynamic-import warnings. |
| `npm.cmd run typecheck` | Passed after correcting the mobile fixture's DOM input type. |
| `npx.cmd playwright test --config=playwright.mobile.config.ts --list` | Passed: listed 12 mobile cases across three Chromium emulation projects. This lists tests only and does not run a browser. |
| `git diff --check` | Passed; Git reported only its LF-to-CRLF conversion notices for edited files. |
| `npm run test:e2e:mobile` | Not run; parent is coordinating browser server runs after implementation freeze. |

The browser execution suite and physical iOS/Android behavior, native keyboards, audio quality/interruption, Home Screen installation and offline relaunch remain unverified. Follow [MOBILE_TEST_GUIDE.md](MOBILE_TEST_GUIDE.md) to record these checks on hardware. A production build or emulated browser pass is not a physical-device pass.
