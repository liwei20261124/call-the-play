export type PadId = 'north' | 'east' | 'south' | 'west';
export type Shape = 'circle' | 'triangle' | 'square' | 'diamond';
export type Color = 'red' | 'blue' | 'green' | 'yellow';
export type Direction = 'up' | 'right' | 'down' | 'left';

export interface Pad {
  id: PadId;
  shape: Shape;
  color: Color;
  direction: Direction;
}

export const PADS: readonly Pad[] = [
  { id: 'north', shape: 'circle', color: 'red', direction: 'up' },
  { id: 'east', shape: 'triangle', color: 'blue', direction: 'right' },
  { id: 'south', shape: 'square', color: 'green', direction: 'down' },
  { id: 'west', shape: 'diamond', color: 'yellow', direction: 'left' },
];

export type Tactic = 'timing' | 'silent-score' | 'shield' | 'final-15';
export type Rank = 'S' | 'A' | 'B' | 'C';
export type Outcome = 'hit' | 'silent' | 'wrong' | 'miss';

export interface Signal {
  pad: Pad;
  silent: boolean;
  shownAt: number;
  deadline: number;
}

export interface Stats {
  score: number;
  combo: number;
  bestCombo: number;
  hits: number;
  silentSuccesses: number;
  mistakes: number;
  shieldUses: number;
  reactions: number[];
}

export interface Game {
  seed: number;
  startedAt: number;
  endsAt: number;
  nextAt: number;
  signal: Signal | null;
  tactics: Tactic[];
  shieldAvailable: boolean;
  stats: Stats;
}

export interface GameOptions {
  seed: number;
  startedAt?: number;
  durationMs?: number;
  tactics?: readonly Tactic[];
}

export interface Judgement {
  game: Game;
  outcome: Outcome;
  points: number;
  shielded: boolean;
}

export const RULES = {
  durationMs: 60_000,
  responseMs: 1_000,
  timingBonusMs: 250,
  penaltyMs: 2_000,
  basePoints: 100,
  silentPoints: 150,
  silentTacticBonus: 100,
  finalWindowMs: 15_000,
  minIntervalMs: 450,
  initialIntervalMs: 1_200,
  intervalStepMs: 50,
} as const;

/** Mulberry32: return the next state and a uniform value in [0, 1). */
export function random(seed: number): { seed: number; value: number } {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { seed: next, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite`);
}

/** A new game has no active signal; call nextSignal at or after startedAt. */
export function createGame(options: GameOptions): Game {
  const startedAt = options.startedAt ?? 0;
  const durationMs = options.durationMs ?? RULES.durationMs;
  finite(options.seed, 'seed');
  finite(startedAt, 'startedAt');
  finite(durationMs, 'durationMs');
  if (durationMs <= 0 || !Number.isFinite(startedAt + durationMs)) throw new RangeError('invalid duration');
  const tactics = [...new Set(options.tactics ?? [])];
  if (tactics.some(t => !(['timing', 'silent-score', 'shield', 'final-15'] as string[]).includes(t))) {
    throw new RangeError('unknown tactic');
  }
  return {
    seed: options.seed >>> 0, startedAt, endsAt: startedAt + durationMs, nextAt: startedAt,
    signal: null, tactics, shieldAvailable: tactics.includes('shield'),
    stats: { score: 0, combo: 0, bestCombo: 0, hits: 0, silentSuccesses: 0, mistakes: 0, shieldUses: 0, reactions: [] },
  };
}

/** Successful streaks speed up the next cue; a mistake resets the interval. */
export function adaptiveInterval(combo: number): number {
  finite(combo, 'combo');
  return Math.max(RULES.minIntervalMs, RULES.initialIntervalMs - Math.max(0, Math.floor(combo)) * RULES.intervalStepMs);
}

/** Create one cue, drawing independently for its pad and its 25% silent chance. */
export function nextSignal(game: Game, now: number): Game {
  finite(now, 'now');
  if (game.signal || now < game.nextAt || now >= game.endsAt) return game;
  const padDraw = random(game.seed);
  const silentDraw = random(padDraw.seed);
  const responseMs = RULES.responseMs + (game.tactics.includes('timing') ? RULES.timingBonusMs : 0);
  return {
    ...game, seed: silentDraw.seed,
    signal: { pad: { ...PADS[Math.floor(padDraw.value * PADS.length)] }, silent: silentDraw.value < 0.25,
      shownAt: now, deadline: Math.min(now + responseMs, game.endsAt) },
  };
}

/** Tap before the deadline, or pass null at/after it to resolve a timeout.
 * A tap at/after the deadline is treated as a timeout, never as a late hit.
 * Returns null when there is no signal, time runs backwards, or a timeout is premature.
 */
export function judge(game: Game, pad: PadId | null, now: number): Judgement | null {
  finite(now, 'now');
  const signal = game.signal;
  if (!signal || now < signal.shownAt || (pad === null && now < signal.deadline)) return null;
  const timedOut = now >= signal.deadline;
  const outcome: Outcome = timedOut ? (signal.silent ? 'silent' : 'miss')
    : (!signal.silent && pad === signal.pad.id ? 'hit' : 'wrong');
  const success = outcome === 'hit' || outcome === 'silent';
  const shielded = !success && game.shieldAvailable;
  const combo = success ? game.stats.combo + 1 : shielded ? game.stats.combo : 0;
  const resolvedAt = timedOut ? signal.deadline : now;
  let points = 0;
  if (success) {
    const base = outcome === 'silent'
      ? RULES.silentPoints * (game.tactics.includes('silent-score') ? 2 : 1)
      : RULES.basePoints;
    points = base * Math.min(5, 1 + Math.floor((combo - 1) / 5));
    if (game.tactics.includes('timing')) points = Math.round(points * 0.8);
    if (game.tactics.includes('final-15') && resolvedAt >= game.endsAt - RULES.finalWindowMs) points *= 2;
  }
  const endsAt = !success && !shielded ? Math.max(resolvedAt, game.endsAt - RULES.penaltyMs) : game.endsAt;
  const stats: Stats = {
    ...game.stats, score: success ? game.stats.score + points : Math.max(0, game.stats.score - RULES.basePoints), combo,
    bestCombo: Math.max(game.stats.bestCombo, combo),
    hits: game.stats.hits + (outcome === 'hit' ? 1 : 0),
    silentSuccesses: game.stats.silentSuccesses + (outcome === 'silent' ? 1 : 0),
    mistakes: game.stats.mistakes + (success ? 0 : 1),
    shieldUses: game.stats.shieldUses + (shielded ? 1 : 0),
    reactions: outcome === 'hit' ? [...game.stats.reactions, now - signal.shownAt] : [...game.stats.reactions],
  };
  const attempts = stats.hits + stats.silentSuccesses + stats.mistakes;
  const accuracy = attempts ? (stats.hits + stats.silentSuccesses) / attempts : 0;
  const speed = Math.round(accuracy * 10);
  const finalSpeed = game.tactics.includes('final-15') && resolvedAt >= endsAt - RULES.finalWindowMs ? 0.75 : 1;
  return { outcome, points, shielded, game: { ...game, endsAt, signal: null, stats,
    shieldAvailable: game.shieldAvailable && !shielded, nextAt: resolvedAt + adaptiveInterval(speed) * finalSpeed } };
}

export function medianReaction(reactions: readonly number[]): number | null {
  if (!reactions.length) return null;
  const sorted = [...reactions].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function rank(score: number): Rank {
  return score >= 10_000 ? 'S' : score >= 7_000 ? 'A' : score >= 4_000 ? 'B' : 'C';
}

export function isFinished(game: Game, now: number): boolean {
  finite(now, 'now');
  return now >= game.endsAt && game.signal === null;
}