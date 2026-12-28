# AI showcase

## The ask

Build a polished, accessible, fast-paced browser booth game for the Event Mini Game hackathon category: match signals, resist silent decoys, draft tactics, and compete on an offline leaderboard.

## JetBrains Air + Junie

### Task 1: Build the game

Junie built the game in 16 files. A human reviewed the work and approved creation and merging of [PR #1](https://github.com/liwei20261124/call-the-play/pull/1), merged as `3682729`.

### Task 2: Fill deployment and documentation gaps

The human requested a Pages deployment workflow, a project-site base path, documentation, and a non-breaking dependency audit. Junie added the workflow, configured Vite's base path as `/call-the-play/`, updated the documentation, ran the audit fix, and verified the tests and build. A human reviewed the work and approved creation and merging of [PR #2](https://github.com/liwei20261124/call-the-play/pull/2), merged as `d822038`.

## The result

CALL THE PLAY! uses TypeScript and Vite for a three-round signal-matching game. Players hold on SILENT decoys, draft tactics between rounds, build a scoring combo, and can save initials and scores in browser storage. The interface supports arrow keys, clicks, and touch; sound is synthesized in the browser. The engine and leaderboard have Vitest unit tests.

## Verification and limitations

- `npm test` passed 18 tests across two files, and `npm run build` passed. The generated `dist/index.html` referenced JS and CSS under `/call-the-play/assets/`.
- `npm audit --omit=dev` reported zero vulnerabilities. After `npm audit fix`, three development-dependency vulnerabilities remained: one moderate and two critical; the reported fix requires a breaking upgrade to Vitest 5.1.2.
- The [live demo](https://liwei20261124.github.io/call-the-play/) is deployed and verified. GitHub Pages Source was set to GitHub Actions and the deploy workflow completed successfully. In a browser play-test, the game started at Round 01/03, a signal card appeared, and holding on a SILENT decoy was judged GOOD HOLD for +150 points.
- Local scores depend on browser storage, and offline reloads are not guaranteed.
- A demo video and Devpost submission are planned for January.