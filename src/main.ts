import './style.css';
import './extra.css';
import { PADS, createGame, judge, nextSignal, isFinished, medianReaction, rank, random, type Game, type PadId, type Tactic } from './engine';
import { addLeaderboardEntry, loadLeaderboard, sanitizeInitials } from './leaderboard';

const root = document.querySelector<HTMLDivElement>('#app')!;
const symbols = { circle: '●', triangle: '▲', square: '■', diamond: '◆' };
const colors = { red: 'coral', blue: 'blue', green: 'mint', yellow: 'gold' };
const arrows = { up: '↑', right: '→', down: '↓', left: '←' };
const tacticInfo: Record<Tactic, { name: string; description: string }> = {
  timing: { name: 'Easy does it', description: 'A wider timing window. All points −20%.' },
  'silent-score': { name: 'Quiet confidence', description: 'Successfully holding on SILENT scores double.' },
  shield: { name: 'Second chance', description: 'Protect your combo and time from one mistake.' },
  'final-15': { name: 'Frenzy finish', description: 'Last 15 seconds: double points, faster signals.' },
};
type Screen = 'attract' | 'playing' | 'draft' | 'end';
let screen: Screen = 'attract';
let game: Game = createGame({ seed: 1 });
let round = 1;
let clock = 0;
let lastFrame = performance.now();
let lastActivity = performance.now();
let muted = false;
let audio: AudioContext | undefined;
let chosen: Tactic[] = [];
let offers: Tactic[] = [];
let feedback = '';
let saved = false;
let initials = '';
let draftStarted = 0;

function sound(good: boolean) {
  if (muted) return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine'; oscillator.frequency.value = good ? 660 : 190;
    gain.gain.setValueAtTime(0.055, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12);
    oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + 0.12);
  } catch { /* Audio is optional. */ }
}
function newGame() {
  round = 1; clock = 0; chosen = []; feedback = ''; saved = false; initials = '';
  game = createGame({ seed: Date.now() >>> 0, startedAt: clock, durationMs: 25_000 });
  screen = 'playing'; lastFrame = performance.now(); render();
}
function selectTactic(tactic: Tactic) {
  if (screen !== 'draft' || !offers.includes(tactic)) return;
  chosen.push(tactic); round++;
  const previous = game;
  const tactics = chosen.filter(t => t !== 'final-15' || round === 3);
  game = createGame({ seed: previous.seed, startedAt: clock, durationMs: 25_000, tactics });
  game.stats = previous.stats;
  game.shieldAvailable = previous.shieldAvailable || (tactic === 'shield');
  feedback = ''; screen = 'playing'; lastFrame = performance.now(); render();
}
function finishRound() {
  if (round === 3) { screen = 'end'; lastActivity = performance.now(); render(); return; }
  screen = 'draft'; draftStarted = performance.now();
  const available = (Object.keys(tacticInfo) as Tactic[]).filter(t => !chosen.includes(t));
  offers = [];
  const count = Math.min(3, available.length);
  while (offers.length < count) {
    const draw = random(game.seed); game.seed = draw.seed;
    offers.push(available.splice(Math.floor(draw.value * available.length), 1)[0]);
  }
  render();
}
function call(pad: PadId) {
  if (screen !== 'playing' || document.hidden) return;
  const result = judge(game, pad, clock);
  if (!result) return;
  game = result.game;
  feedback = result.shielded ? 'SHIELD SAVED!' : result.outcome === 'hit' ? `NICE CALL +${result.points}` : result.outcome === 'silent' ? `GOOD HOLD +${result.points}` : 'NOT QUITE! −2 SEC';
  sound(result.outcome === 'hit' || result.outcome === 'silent');
  render();
}
function stat(label: string, value: string, note = '') { return `<div class="stat"><div class="section-label">${label}</div><strong>${value}</strong>${note ? `<small>${note}</small>` : ''}</div>`; }
function signalMarkup() {
  const signal = screen === 'playing' ? game.signal : { pad: PADS[1], silent: false, shownAt: 0, deadline: 1 };
  if (!signal) return '<div class="signal-card"><span class="section-label">GET READY</span></div>';
  if (signal.silent) return '<div class="signal-card silent"><div class="silent-word">SILENT</div><div class="signal-dir">HOLD YOUR PLAY</div></div>';
  const p = signal.pad;
  return `<div class="signal-card ${screen === 'attract' ? 'demo' : ''}"><div class="shape ${colors[p.color]}">${symbols[p.shape]}</div><div class="signal-name">${p.color.toUpperCase()} ${p.shape.toUpperCase()}</div><div class="signal-dir">${arrows[p.direction]} ${p.direction.toUpperCase()}</div></div>`;
}
function overlay() {
  if (screen === 'playing') return '';
  if (screen === 'attract') return `<div class="overlay"><div class="overlay-inner"><div class="eyebrow">YOUR MOMENT TO MAKE THE CALL</div><h2>Ready, signal caller?</h2><p>Match the signal. Build your streak.<br>When it says <b>SILENT</b>, don't press a thing.</p><div class="mini-instructions"><span>◈ MATCH THE PAD</span><span>✦ HOLD ON SILENT</span><span>↑ USE ARROW KEYS</span></div><div class="demo-signal">${signalMarkup()}</div><button class="primary start-prompt" data-action="start">PRESS ANY KEY / TAP TO PLAY →</button></div></div>`;
  if (screen === 'draft') return `<div class="overlay"><div class="overlay-inner"><div class="eyebrow">ROUND ${round} COMPLETE</div><h2>Pick your next play.</h2><p>Choose a tactic. First card auto-selected after 10 seconds.</p><div class="drafts">${offers.map((t, i) => `<button class="draft" data-tactic="${t}"><div class="section-label">TACTIC 0${i + 1}</div><b>${tacticInfo[t].name}</b><span>${tacticInfo[t].description}</span></button>`).join('')}</div></div></div>`;
  const attempts = game.stats.hits + game.stats.silentSuccesses + game.stats.mistakes;
  const accuracy = attempts ? Math.round((game.stats.hits + game.stats.silentSuccesses) / attempts * 100) : 0;
  const reaction = medianReaction(game.stats.reactions);
  const leaders = loadLeaderboard();
  return `<div class="overlay"><div class="overlay-inner"><div class="eyebrow">THAT'S THE GAME</div><h2>Caller rank ${rank(game.stats.score)}</h2><div class="results"><div><strong>${game.stats.score.toLocaleString()}</strong><span>Score</span></div><div><strong>${accuracy}%</strong><span>Accuracy</span></div><div><strong>${game.stats.bestCombo}</strong><span>Best combo</span></div><div><strong>${reaction === null ? '—' : `${Math.round(reaction)}ms`}</strong><span>Median reaction</span></div></div>${saved ? '<p>Score saved! Nice calling.</p>' : '<form id="score-form"><label for="initials" class="section-label">YOUR INITIALS</label> <input id="initials" class="initials" maxlength="3" autocomplete="off" aria-label="Three letter initials" value="' + initials + '" required pattern="[A-Za-z]{3}"> <button class="primary" type="submit">SAVE SCORE</button></form>'}<div class="leaderboard"><b>LOCAL LEADERBOARD</b><br>${leaders.length ? leaders.slice(0, 5).map((entry, i) => `${i + 1}. ${entry.initials} &nbsp; ${entry.score.toLocaleString()}`).join(' &nbsp; · &nbsp; ') : 'Be the first to make the board.'}</div><button class="icon-btn" data-action="start">PLAY AGAIN →</button><p>Returns to the start screen after 5 seconds idle.</p></div></div>`;
}
function render() {
  const seconds = screen === 'playing' ? Math.ceil(Math.max(0, game.endsAt - clock) / 1000) : 25;
  const multiplier = Math.min(5, 1 + Math.floor(Math.max(0, game.stats.combo - 1) / 5));
  root.innerHTML = `<main class="app"><header class="topbar"><div class="brand">CALL <span>THE</span> PLAY!</div><div class="top-actions"><button class="icon-btn" data-action="sound" aria-label="${muted ? 'Unmute' : 'Mute'} sound">${muted ? '♪ OFF' : '♪ SOUND'}</button><button class="icon-btn" data-action="fullscreen" aria-label="Toggle fullscreen">⛶ FULLSCREEN</button></div></header><section class="hero"><div class="eyebrow">THE QUICK-FIRE SIGNAL GAME</div><h1>CALL <em>THE</em> PLAY!</h1><p>Read the signal. Trust your instincts. Make the call.</p></section><section class="board" aria-label="Game board"><div class="board-top"><span class="section-label">THE SIGNAL FIELD</span><span class="live">${screen === 'playing' ? 'GAME ON' : 'READY TO PLAY'}</span></div><div class="game-grid"><aside class="side">${stat('SCORE', game.stats.score.toLocaleString(), 'points on the board')}${stat('COMBO', `${game.stats.combo}`, `×${multiplier} multiplier`)}<div class="extra"><div class="section-label">YOUR TACTICS</div><div class="tactics-list">${chosen.length ? chosen.map(t => tacticInfo[t].name).join('<br>') : 'No tactics yet'}</div></div></aside><div class="center">${signalMarkup()}<div class="hint">${screen === 'playing' ? (game.signal?.silent ? 'DON’T PRESS ANYTHING' : 'MATCH THE SIGNAL BELOW') : 'WATCH THE SIGNAL'}</div><div class="progress"><span id="signal-progress"></span></div><div class="feedback" aria-live="polite">${document.hidden && screen === 'playing' ? 'PAUSED' : feedback}</div></div><aside class="side right">${stat('TIME LEFT', `${seconds}s`, 'in this round')}${stat('ROUND', `0${round} / 03`, 'three rounds total')}<div class="extra"><div class="section-label">ROUND PROGRESS</div><div class="round-dots">${[1, 2, 3].map(n => `<i class="${n <= round ? 'on' : ''}"></i>`).join('')}</div></div></aside></div><div class="pads">${PADS.map(p => `<button class="pad" data-pad="${p.id}" aria-label="${p.color} ${p.shape}, ${p.direction} arrow"><span class="pad-shape ${colors[p.color]}">${symbols[p.shape]}</span><span class="pad-text">${p.color.toUpperCase()} ${p.shape.toUpperCase()}<small>${arrows[p.direction]} ${p.direction.toUpperCase()} ARROW</small></span></button>`).join('')}</div>${overlay()}</section><footer class="footer"><span>GOOD CALLS. GREAT INSTINCTS.</span><span>BUILT FOR THE MOMENT ✦</span></footer></main>`;
}
root.addEventListener('click', event => {
  const target = event.target as HTMLElement;
  const button = target.closest<HTMLElement>('button');
  if (button?.dataset.action === 'sound') { muted = !muted; render(); return; }
  if (button?.dataset.action === 'fullscreen') { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); return; }
  if (screen === 'attract') { newGame(); return; }
  if (button?.dataset.action === 'start') { newGame(); return; }
  if (button?.dataset.pad) call(button.dataset.pad as PadId);
  if (button?.dataset.tactic) selectTactic(button.dataset.tactic as Tactic);
});
root.addEventListener('input', event => { if ((event.target as HTMLElement).id === 'initials') { const input = event.target as HTMLInputElement; initials = sanitizeInitials(input.value); input.value = initials; lastActivity = performance.now(); } });
root.addEventListener('submit', event => { event.preventDefault(); if (screen === 'end' && initials.length === 3) { addLeaderboardEntry(initials, game.stats.score); saved = true; lastActivity = performance.now(); render(); } });
document.addEventListener('keydown', event => {
  if (screen === 'attract') { event.preventDefault(); newGame(); return; }
  if (screen === 'end') { lastActivity = performance.now(); return; }
  if (event.repeat || screen !== 'playing') return;
  const keys: Record<string, PadId> = { ArrowUp: 'north', ArrowRight: 'east', ArrowDown: 'south', ArrowLeft: 'west' };
  if (keys[event.key]) { event.preventDefault(); call(keys[event.key]); }
});
document.addEventListener('visibilitychange', () => { lastFrame = performance.now(); if (!document.hidden && screen === 'draft') draftStarted = performance.now(); if (!document.hidden && screen === 'end') lastActivity = performance.now(); render(); });
function tick(now: number) {
  const delta = Math.max(0, now - lastFrame); lastFrame = now;
  if (screen === 'playing' && !document.hidden) {
    clock += delta;
    if (game.signal && clock >= game.signal.deadline) {
      const result = judge(game, null, clock);
      if (result) { game = result.game; feedback = result.shielded ? 'SHIELD SAVED!' : result.outcome === 'silent' ? `GOOD HOLD +${result.points}` : 'MISSED! −2 SEC'; sound(result.outcome === 'silent'); render(); }
    }
    if (isFinished(game, clock)) finishRound();
    else {
      const previous = game.signal; game = nextSignal(game, clock);
      if (previous !== game.signal) { feedback = ''; render(); }
      const timer = root.querySelector('.side.right .stat strong'); if (timer) timer.textContent = `${Math.ceil(Math.max(0, game.endsAt - clock) / 1000)}s`;
      const bar = root.querySelector<HTMLElement>('#signal-progress');
      if (bar) bar.style.width = game.signal ? `${Math.max(0, (game.signal.deadline - clock) / (game.signal.deadline - game.signal.shownAt)) * 100}%` : '0%';
    }
  } else if (screen === 'draft' && !document.hidden && now - draftStarted >= 10_000) { selectTactic(offers[0]); }
  else if (screen === 'end' && !document.hidden && now - lastActivity >= 5000) { screen = 'attract'; game = createGame({ seed: 1 }); round = 1; chosen = []; render(); }
  requestAnimationFrame(tick);
}
render(); requestAnimationFrame(tick);