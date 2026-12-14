import { rankLevel, rankTitle } from '@/engine/rank';
import type { StatKey } from '@/hud/palette';

import type { GameState } from '@/data/state';

/** A payoff to show after the player confirms something is done. */
export type Celebration =
  | { kind: 'mission'; optional: boolean; title: string; stat: StatKey; xp: number }
  | { kind: 'story'; title: string; stat: StatKey; xp: number }
  | { kind: 'rank'; level: number; title: string };

/**
 * What changed between two states that deserves a celebration: newly completed missions and side jobs,
 * newly finished stories, then a rank-up if lifetime XP crossed into a new rank.
 */
export function detectCelebrations(prev: GameState, next: GameState): Celebration[] {
  const out: Celebration[] = [];
  const wasDone = new Set(prev.missions.filter((m) => m.status === 'completed').map((m) => `${m.id}@${m.acceptedOn}`));
  for (const m of next.missions) {
    if (m.status !== 'completed' || wasDone.has(`${m.id}@${m.acceptedOn}`)) continue;
    out.push({ kind: 'mission', optional: !!m.optional, title: m.title, stat: m.stat, xp: m.earnedXp ?? m.xp });
  }
  const wasFinished = new Set(prev.stories.filter((s) => s.completedOn).map((s) => s.id));
  for (const s of next.stories) {
    if (!s.completedOn || wasFinished.has(s.id)) continue;
    const last = s.chapters.find((c) => c.doneOn === s.completedOn && c.xp) ?? s.chapters[s.chapters.length - 1];
    out.push({ kind: 'story', title: s.title, stat: s.stat, xp: last?.xp ?? 0 });
  }
  const before = rankLevel(prev.totalXp);
  const after = rankLevel(next.totalXp);
  if (after > before) out.push({ kind: 'rank', level: after, title: rankTitle(after) });
  return out;
}
