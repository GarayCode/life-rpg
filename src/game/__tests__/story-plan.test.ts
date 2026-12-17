import { describe, expect, it } from 'vitest';

import { INITIAL_STATE, reducer, type GameState } from '@/data/state';
import type { StoryPlan } from '@/game/missions';
import { checkpointChapters, missionsThisWeek, pacing, paceWarning, planSummary, storyForMission, suggestMissions } from '@/game/story-plan';

const lose: StoryPlan = { unit: 'lb', start: 185, target: 175, startsOn: '2026-12-17', endsOn: '2027-01-13', mode: 'reading', log: [], routineIds: [] };
const save: StoryPlan = { unit: '$', start: 0, target: 1000, startsOn: '2026-12-17', endsOn: '2027-01-13', mode: 'total', log: [], routineIds: [] };

describe('pacing', () => {
  it('10 lb in 4 weeks is 2.5 lb a week', () => {
    const p = pacing(lose);
    expect(p.days).toBe(28);
    expect(p.perWeek).toBeCloseTo(2.5);
  });
  it('$1,000 in 4 weeks is $250 a week', () => {
    expect(pacing(save).perWeek).toBeCloseTo(250);
  });
  it('warns when weight loss is faster than 2 lb a week', () => {
    expect(paceWarning(lose)).toEqual({ text: 'Faster than the usual 1–2 lb/week.', weeks: 5 });
    expect(paceWarning({ ...lose, endsOn: '2027-01-27' })).toBeNull();
    expect(paceWarning(save)).toBeNull();
  });
  it('makes one checkpoint chapter per week', () => {
    expect(checkpointChapters(lose).map((c) => c.goal)).toEqual([182.5, 180, 177.5, 175]);
    expect(checkpointChapters(save)[0].title).toBe('Week 1 · reach $250');
  });
});

describe('planSummary', () => {
  it('tracks this week and the status', () => {
    const s = planSummary({ ...lose, log: [{ date: '2026-12-19', value: 183.4 }] }, '2026-12-19');
    expect(s.weekIndex).toBe(0);
    expect(s.week.need).toBeCloseTo(2.5);
    expect(s.week.done).toBeCloseTo(1.6);
    expect(s.status).toBe('ahead');
    expect(s.repace).toBeNull();
  });
  it('re-paces after a short week: $190 of $250 means $270 a week now', () => {
    const p = { ...save, log: [{ date: '2026-12-22', value: 190 }, { date: '2026-12-25', value: 300 }] };
    const s = planSummary(p, '2026-12-26');
    expect(s.weekIndex).toBe(1);
    expect(s.week.need).toBeCloseTo(270);
    expect(s.week.done).toBeCloseTo(110);
    expect(s.repace).toEqual({ short: expect.closeTo(60), was: expect.closeTo(250), now: expect.closeTo(270) });
    expect(planSummary({ ...p, ackWeek: 1 }, '2026-12-26').repace).toBeNull();
  });
});

describe('suggestMissions', () => {
  it('suggests workouts for weight loss and deposits for savings', () => {
    expect(suggestMissions({ title: 'Lose 10 lbs', stat: 'health', unit: 'lb', start: 185, target: 175, perWeek: 2.5 })[0].title).toBe('Work out 30 min');
    const money = suggestMissions({ title: 'Save $1,000', stat: 'money', unit: '$', start: 0, target: 1000, perWeek: 250 });
    expect(money[0]).toMatchObject({ title: 'Move $50 to savings', deposit: 50 });
  });
});

describe('story reducer', () => {
  const start = (): GameState =>
    reducer(INITIAL_STATE, {
      type: 'addStory',
      date: '2026-12-17',
      title: 'Save $1,000',
      stat: 'money',
      chapters: [],
      plan: { unit: '$', start: 0, target: 1000, endsOn: '2027-01-13', mode: 'total' },
      missions: [{ title: 'Move $50 to savings', stat: 'money', xp: 30, rule: { kind: 'daily' }, deposit: 50 }],
    });

  it('creates weekly chapters, a linked routine and today\'s mission', () => {
    const s = start();
    const story = s.stories[0];
    expect(story.chapters.map((c) => c.goal)).toEqual([250, 500, 750, 1000]);
    expect(s.routines).toHaveLength(1);
    expect(story.plan!.routineIds).toEqual([s.routines[0].id]);
    const m = s.missions.find((x) => x.recurId === s.routines[0].id)!;
    expect(m.acceptedOn).toBe('2026-12-17');
    expect(storyForMission(s.stories, m)?.id).toBe(story.id);
  });

  it('a deposit mission logs the deposit; reaching a checkpoint ticks its chapter', () => {
    let s = start();
    const m = s.missions.find((x) => x.recurId)!;
    s = reducer(s, { type: 'completeMission', date: '2026-12-17', id: m.id });
    expect(s.stories[0].plan!.log).toEqual([{ date: '2026-12-17', value: 50 }]);
    expect(missionsThisWeek(s.routines, s.missions, s.stories[0].plan!.routineIds, '2026-12-17', '2026-12-23')).toEqual({ done: 1, of: 7 });
    s = reducer(s, { type: 'logStoryProgress', date: '2026-12-18', storyId: s.stories[0].id, value: 520 });
    expect(s.stories[0].chapters.filter((c) => c.doneOn).map((c) => c.id)).toEqual(['1', '2']);
    // The last chapter waits for you, even past the target.
    s = reducer(s, { type: 'logStoryProgress', date: '2026-12-19', storyId: s.stories[0].id, value: 1000 });
    expect(s.stories[0].chapters.at(-1)!.doneOn).toBeUndefined();
    expect(s.stories[0].completedOn).toBeUndefined();
  });

  it('moving the end date re-paces; removing the story removes its routines', () => {
    let s = start();
    const id = s.stories[0].id;
    s = reducer(s, { type: 'answerRepace', storyId: id, week: 1, extendDays: 7 });
    expect(s.stories[0].plan).toMatchObject({ endsOn: '2027-01-20', ackWeek: 1 });
    s = reducer(s, { type: 'removeStory', storyId: id });
    expect(s.routines).toHaveLength(0);
    expect(s.missions.filter((m) => m.status === 'active')).toHaveLength(0);
  });

  it('a story without a plan still works as before', () => {
    const s = reducer(INITIAL_STATE, { type: 'addStory', date: '2026-12-17', title: 'Learn guitar', stat: 'skills', chapters: ['Chords', '', 'Song'] });
    expect(s.stories[0].plan).toBeUndefined();
    expect(s.stories[0].chapters).toHaveLength(2);
  });
});
