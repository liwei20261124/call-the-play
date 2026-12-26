import { describe, expect, it } from 'vitest';
import { adaptiveInterval, createGame, isFinished, judge, medianReaction, nextSignal, PADS, random, rank, RULES } from './engine';
import type { Game, Tactic } from './engine';

function cue(silent = false, tactics: Tactic[] = [], shownAt = 0): Game {
  const game = createGame({ seed: 1, tactics });
  return { ...game, signal: { pad: PADS[0], silent, shownAt, deadline: shownAt + 1000 } };
}

describe('game creation and signals', () => {
  it('creates independent clean games and validates options', () => {
    const first = createGame({ seed: 1, tactics: ['shield', 'shield'] });
    const second = createGame({ seed: 1 });
    first.stats.reactions.push(12);
    expect(second.stats.reactions).toEqual([]);
    expect(first.tactics).toEqual(['shield']);
    expect(second.signal).toBeNull();
    expect(second.stats.score).toBe(0);
    expect(() => createGame({ seed: 1, durationMs: 0 })).toThrow();
    expect(() => createGame({ seed: NaN })).toThrow();
  });

  it('uses four distinct matching pad attributes', () => {
    for (const key of ['id', 'shape', 'color', 'direction'] as const) {
      expect(new Set(PADS.map(p => p[key])).size).toBe(4);
    }
  });

  it('replays seeded draws and does not draw before ready or while active', () => {
    expect(random(123)).toEqual(random(123));
    expect(random(123).value).toBeGreaterThanOrEqual(0);
    expect(random(123).value).toBeLessThan(1);
    const game = createGame({ seed: 123, startedAt: 100 });
    expect(nextSignal(game, 99)).toBe(game);
    const first = nextSignal(game, 100);
    expect(first).toEqual(nextSignal(createGame({ seed: 123, startedAt: 100 }), 100));
    expect(PADS).toContainEqual(first.signal?.pad);
    expect(nextSignal(first, 101)).toBe(first);
    expect(game.signal).toBeNull();
  });

  it('applies timing tactic and caps the deadline at game end', () => {
    expect(nextSignal(createGame({ seed: 1, tactics: ['timing'] }), 0).signal?.deadline).toBe(1250);
    expect(nextSignal(createGame({ seed: 1, durationMs: 100 }), 0).signal?.deadline).toBe(100);
  });
});

describe('judging and scoring', () => {
  it('accepts only a correct non-silent tap before the deadline', () => {
    const game = cue();
    expect(judge(game, null, 999)).toBeNull();
    expect(judge(game, 'north', -1)).toBeNull();
    const result = judge(game, 'north', 200)!;
    expect(result.outcome).toBe('hit');
    expect(result.points).toBe(100);
    expect(result.game.stats.reactions).toEqual([200]);
    expect(game.stats.hits).toBe(0);
    expect(judge(result.game, 'north', 201)).toBeNull();
    expect(judge(game, 'north', 1000)?.outcome).toBe('miss');
    expect(judge(game, 'east', 200)?.outcome).toBe('wrong');
  });

  it('rewards withholding on silent signals and penalizes tapping them', () => {
    expect(judge(cue(true), 'north', 1)?.outcome).toBe('wrong');
    const result = judge(cue(true, ['silent-score']), null, 1000)!;
    expect(result.outcome).toBe('silent');
    expect(result.points).toBe(300);
    expect(result.game.stats.silentSuccesses).toBe(1);
    expect(result.game.stats.reactions).toEqual([]);
  });

  it('scales combo and adjusts interval based on accuracy after a mistake', () => {
    let game = cue();
    for (let i = 1; i <= 6; i++) {
      const result = judge(game, 'north', game.signal!.shownAt + 10)!;
      expect(result.points).toBe(i <= 5 ? 100 : 200);
      game = { ...result.game, signal: { pad: PADS[0], silent: false, shownAt: result.game.nextAt, deadline: result.game.nextAt + 1000 } };
    }
    expect(game.stats.bestCombo).toBe(6);
    const failed = judge(game, 'east', game.signal!.shownAt + 10)!;
    expect(failed.game.stats.combo).toBe(0);
    expect(failed.game.endsAt).toBe(game.endsAt - RULES.penaltyMs);
    expect(failed.game.nextAt).toBe(game.signal!.shownAt + 10 + adaptiveInterval(Math.round(6 / 7 * 10)));
    expect(failed.game.stats.score).toBe(game.stats.score - 100);
    expect(adaptiveInterval(100)).toBe(RULES.minIntervalMs);
  });

  it('consumes one shield without losing combo or time', () => {
    const game = { ...cue(false, ['shield']), stats: { ...cue().stats, combo: 3 } };
    const result = judge(game, 'east', 1)!;
    expect(result.shielded).toBe(true);
    expect(result.game.stats.combo).toBe(3);
    expect(result.game.endsAt).toBe(game.endsAt);
    expect(result.game.stats.mistakes).toBe(1);
    expect(result.game.stats.shieldUses).toBe(1);
    const again = { ...result.game, signal: { ...game.signal!, shownAt: 2000, deadline: 3000 } };
    expect(judge(again, 'east', 2001)?.game.endsAt).toBe(game.endsAt - RULES.penaltyMs);
  });

  it('doubles points in the final 15 seconds and caps penalties at resolution', () => {
    expect(judge(cue(false, ['final-15'], 44_999), 'north', 45_000)?.points).toBe(200);
    expect(judge(cue(false, ['final-15'], 44_000), 'north', 44_999)?.points).toBe(100);
    const game = { ...cue(), endsAt: 1500 };
    const result = judge(game, 'east', 900)!;
    expect(result.game.endsAt).toBe(900);
    expect(isFinished(result.game, 900)).toBe(true);
    expect(nextSignal(result.game, 900)).toBe(result.game);
  });

  it('applies timing tradeoff and caps the multiplier at five', () => {
    expect(judge(cue(false, ['timing']), 'north', 100)?.points).toBe(80);
    const game = cue();
    game.stats.combo = 50;
    expect(judge(game, 'north', 100)?.points).toBe(500);
  });

  it('speeds up in the final window with the final tactic', () => {
    const normal = judge(cue(false, [], 45_000), 'north', 45_100)!;
    const fast = judge(cue(false, ['final-15'], 45_000), 'north', 45_100)!;
    expect(fast.game.nextAt - 45_100).toBe((normal.game.nextAt - 45_100) * 0.75);
  });

  it('resolves overdue signals at their deadline before ending', () => {
    const game = { ...cue(true), endsAt: 1000 };
    expect(isFinished(game, 2000)).toBe(false);
    const result = judge(game, 'north', 2000)!;
    expect(result.outcome).toBe('silent');
    expect(isFinished(result.game, 2000)).toBe(true);
  });
});

describe('summary helpers', () => {
  it('calculates medians without changing the source', () => {
    const values = [300, 100, 200, 400];
    expect(medianReaction([])).toBeNull();
    expect(medianReaction([3, 1, 2])).toBe(2);
    expect(medianReaction(values)).toBe(250);
    expect(values).toEqual([300, 100, 200, 400]);
  });

  it('uses inclusive rank thresholds', () => {
    expect([0, 1999, 2000, 4000, 7000, 10000].map(rank)).toEqual(['C', 'C', 'C', 'B', 'A', 'S']);
  });
});