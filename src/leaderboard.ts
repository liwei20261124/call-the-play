export interface LeaderboardEntry {
  initials: string;
  score: number;
}

export interface LeaderboardStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const LEADERBOARD_KEY = 'call-the-play:leaderboard';
export const LEADERBOARD_LIMIT = 10;

export function sanitizeInitials(initials: string): string {
  return initials.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
}

function defaultStorage(): LeaderboardStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function normalizeEntries(value: unknown): LeaderboardEntry[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item): LeaderboardEntry[] => {
    if (!item || typeof item !== 'object' || typeof item.initials !== 'string' ||
        typeof item.score !== 'number' || !Number.isFinite(item.score)) return [];
    const initials = sanitizeInitials(item.initials);
    return initials.length === 3 ? [{ initials, score: item.score }] : [];
  }).map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.score - a.entry.score || a.index - b.index)
    .slice(0, LEADERBOARD_LIMIT)
    .map(({ entry }) => entry);
}

export function loadLeaderboard(storage: LeaderboardStorage | null = defaultStorage()): LeaderboardEntry[] {
  try {
    const value = storage?.getItem(LEADERBOARD_KEY);
    return value == null ? [] : normalizeEntries(JSON.parse(value));
  } catch {
    return [];
  }
}

export function addLeaderboardEntry(
  initials: string,
  score: number,
  storage: LeaderboardStorage | null = defaultStorage(),
): LeaderboardEntry[] {
  const entries = loadLeaderboard(storage);
  const cleanInitials = typeof initials === 'string' ? sanitizeInitials(initials) : '';
  if (cleanInitials.length !== 3 || typeof score !== 'number' || !Number.isFinite(score)) return entries;

  const updated = normalizeEntries([...entries, { initials: cleanInitials, score }]);
  try {
    storage?.setItem(LEADERBOARD_KEY, JSON.stringify(updated));
  } catch {
    // Return the updated leaderboard even when persistence is unavailable.
  }
  return updated;
}