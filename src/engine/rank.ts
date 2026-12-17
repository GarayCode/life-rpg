/** Overall Rank never goes down: it is a pure function of lifetime XP. */

export const XP_PER_STAT_POINT_GAINED = 10;

export function rankLevel(totalXp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, totalXp) / 100)) + 1;
}

export function xpForRank(level: number): number {
  return 100 * (level - 1) * (level - 1);
}

/** Progress (0-1) from the current rank to the next. */
export function rankProgress(totalXp: number): number {
  const level = rankLevel(totalXp);
  const from = xpForRank(level);
  const to = xpForRank(level + 1);
  return (totalXp - from) / (to - from);
}

/** Weekly bonus: 10 XP per stat point gained across all stats (losses don't subtract). */
export function weeklyStatBonus(previous: Record<string, number | null>, current: Record<string, number | null>): number {
  let gained = 0;
  for (const key of Object.keys(current)) {
    const before = previous[key];
    const now = current[key];
    if (typeof before === 'number' && typeof now === 'number' && now > before) gained += now - before;
  }
  return gained * XP_PER_STAT_POINT_GAINED;
}

/** Original rank titles, one per level; past the list the last title gets a tier number. */
export const RANK_TITLES = [
  'New in Town',
  'Hustler',
  'Runner',
  'Operator',
  'Fixer',
  'Shot Caller',
  'Boss',
  'Mogul',
  'Kingpin',
  'Legend',
] as const;

export function rankTitle(level: number): string {
  const i = Math.max(1, Math.floor(level)) - 1;
  if (i < RANK_TITLES.length) return RANK_TITLES[i];
  return `${RANK_TITLES[RANK_TITLES.length - 1]} ${i - RANK_TITLES.length + 2}`;
}
