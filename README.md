# CALL THE PLAY!

A quick-fire signal-calling booth game. Read the signal, make the call, and keep your cool when the play goes silent.

## Live demo

The expected GitHub Pages address is https://liwei20261124.github.io/call-the-play/; deployment availability has not been verified.

## How to play

Press any key or tap the attract screen to start. Match the signal's shape, color, and direction to a pad using the arrow keys, a mouse click, or touch. When **SILENT** appears, press nothing until it expires.

Play three 25-second rounds, choosing a tactic between rounds; the first offered tactic is selected after 10 seconds. Successful calls and holds build a combo and increase your multiplier. Mistakes normally break the combo, cost points and shorten the round; a shield can protect combo and time once. The game pauses when its tab is hidden.

After the final round, enter three letters to save your score on the local leaderboard. Scores depend on browser storage and are not shared across devices. The results screen returns to attract mode after five seconds of inactivity. Sound and fullscreen controls are available on screen.

## Run and build

Requires Node.js 20 or newer.

```sh
npm install
npm run dev
npm test
npm run build
```

The production files are in `dist/`; Vite uses `/call-the-play/` as the GitHub Pages base path. Gameplay makes no network requests; scores are stored locally when browser storage is available. Offline use after a reload is not guaranteed because there is no service worker.

## JetBrains tools used

Built with JetBrains Air + Junie. See [AI_SHOWCASE.md](AI_SHOWCASE.md) for the case study and verification evidence.