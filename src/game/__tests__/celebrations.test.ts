import { describe, expect, it } from 'vitest';

import { INITIAL_STATE, reducer } from '@/data/state';
import { rankTitle } from '@/engine/rank';

import { detectCelebrations } from '../celebrations';

const D = '2026-12-14';
const job = { id: 'side:walk', title: 'Walk the dog', stat: 'health' as const, xp: 40, tier: 'hustle' as const };

describe('detectCelebrations', () => {
  it('celebrates a finished side job with the XP paid', () => {
    let s = reducer(INITIAL_STATE, { type: 'acceptMission', date: D, mission: job, optional: true });
    const next = reducer(s, { type: 'completeMission', date: D, id: job.id });
    expect(detectCelebrations(s, next)).toEqual([{ kind: 'mission', optional: true, title: 'Walk the dog', stat: 'health', xp: 40 }]);
    s = next;
    expect(detectCelebrations(s, s)).toEqual([]);
  });

  it('celebrates a finished story, then the rank-up', () => {
    let s = reducer(INITIAL_STATE, { type: 'addStory', date: D, title: 'Run a 10K', stat: 'health', chapters: ['Train'] });
    const id = s.stories[0].id;
    const next = reducer(s, { type: 'completeChapter', date: D, storyId: id, chapterId: '1' });
    const found = detectCelebrations(s, next);
    expect(found[0]).toMatchObject({ kind: 'story', title: 'Run a 10K', xp: 600 });
    expect(found[1]).toEqual({ kind: 'rank', level: 3, title: rankTitle(3) });
    s = next;
  });

  it('names ranks past the list', () => {
    expect(rankTitle(1)).toBe('New in Town');
    expect(rankTitle(12)).toBe('Legend 3');
  });
});
