# AI showcase

## The ask

Build a polished, accessible, fast-paced browser booth game for the Event Mini Game hackathon category: match signals, resist silent decoys, draft tactics, and compete on an offline leaderboard.

## JetBrains Air + Junie

The project describes itself as built with JetBrains Air + Junie. The available record does not establish the individual earlier Junie tasks, human interventions, or IDE actions.

For this gap-filling task, the human requested a Pages deployment workflow, a project-site base path, documentation, and a non-breaking dependency audit. Junie added the workflow, configured the base path, updated the documentation, ran the audit fix, and verified the tests and build. No human review or code changes during this task are established by the available record.

## The result

CALL THE PLAY! uses TypeScript and Vite for a three-round signal-matching game. Players hold on SILENT decoys, draft tactics between rounds, build a scoring combo, and can save initials and scores in browser storage. The interface supports arrow keys, clicks, and touch; sound is synthesized in the browser. The engine and leaderboard have Vitest unit tests.

## Verification and limitations

- `npm test` passed 18 tests across two files, and `npm run build` passed. The generated `dist/index.html` referenced JS and CSS under `/call-the-play/assets/`.
- `npm audit --omit=dev` reported zero vulnerabilities. After `npm audit fix`, three development-dependency vulnerabilities remained: one moderate and two critical; the reported fix requires a breaking upgrade to Vitest 5.1.2.
- A live deployment has not been verified; GitHub Pages must be configured with Source set to GitHub Actions. Local scores depend on browser storage, and offline reloads are not guaranteed.
- No screenshots or detailed interaction transcript are available as evidence for additional claims.