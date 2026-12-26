import { describe, expect, it } from 'vitest';
import {
  addLeaderboardEntry,
  LEADERBOARD_KEY,
  LEADERBOARD_LIMIT,
  loadLeaderboard,
  sanitizeInitials,
  type LeaderboardStorage,
} from './leaderboard';

function memoryStorage(initial: string | null = null): LeaderboardStorage {
  let value = initial;
  return {
    getItem: (key) => key === LEADERBOARD_KEY ? value : null,
    setItem: (key, next) => { if (key === LEADERBOARD_KEY) value = next; },
  };
}

describe('leaderboard', () => {
  it('sanitizes initials and persists entries in descending stable score order', () => {
    const storage = memoryStorage();
    expect(sanitizeInitials(' a-1b cD ')).toBe('ABC');
    addLeaderboardEntry('first', 10, storage);
    addLeaderboardEntry('sec', 20, storage);
    addLeaderboardEntry('third', 10, storage);
    expect(loadLeaderboard(storage)).toEqual([
      { initials: 'SEC', score: 20 },
      { initials: 'FIR', score: 10 },
      { initials: 'THI', score: 10 },
    ]);
  });

  it('bounds entries and preserves earlier entries when scores tie at the cutoff', () => {
    const storage = memoryStorage();
    for (let i = 0; i < LEADERBOARD_LIMIT; i++) addLeaderboardEntry('old', 10, storage);
    expect(addLeaderboardEntry('new', 10, storage)).toEqual(
      Array.from({ length: LEADERBOARD_LIMIT }, () => ({ initials: 'OLD', score: 10 })),
    );
    expect(addLeaderboardEntry('top', 11, storage)[0]).toEqual({ initials: 'TOP', score: 11 });
    expect(loadLeaderboard(storage)).toHaveLength(LEADERBOARD_LIMIT);
  });

  it('ignores invalid entries and recovers from malformed stored data', () => {
    const storage = memoryStorage('{');
    expect(loadLeaderboard(storage)).toEqual([]);
    expect(addLeaderboardEntry('a1', 4, storage)).toEqual([]);
    expect(addLeaderboardEntry('abc', Infinity, storage)).toEqual([]);
    expect(addLeaderboardEntry('abc', 4, storage)).toEqual([{ initials: 'ABC', score: 4 }]);
    expect(loadLeaderboard(memoryStorage(JSON.stringify([
      null, {}, { initials: 'a-b-c', score: 2 }, { initials: 'bad', score: '3' },
      { initials: 'ab', score: 10 }, { initials: 'xyz', score: 3 },
    ])))).toEqual([{ initials: 'XYZ', score: 3 }, { initials: 'ABC', score: 2 }]);
    expect(loadLeaderboard(memoryStorage('{}'))).toEqual([]);
  });

  it('handles unavailable storage and read or write exceptions', () => {
    expect(loadLeaderboard(null)).toEqual([]);
    expect(addLeaderboardEntry('abc', 1, null)).toEqual([{ initials: 'ABC', score: 1 }]);
    const broken: LeaderboardStorage = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    };
    expect(loadLeaderboard(broken)).toEqual([]);
    expect(addLeaderboardEntry('abc', 1, broken)).toEqual([{ initials: 'ABC', score: 1 }]);
  });
});