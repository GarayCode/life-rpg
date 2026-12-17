import { describe, expect, it } from 'vitest';

import { TARGET_MISSION_XP_30 } from '@/engine';
import { HUSTLES, optionalBoard, dailyBoard } from '@/game/missions';

import { expireMissions, INITIAL_STATE, reducer } from '../state';
import { computeDaily, DAILY_GOAL_XP } from '../daily';
import { computeStats } from '../stats';

const D = '2026-12-07';

describe('stories', () => {
  it('awards chapter XP and a finishing bonus', () => {
    let s = reducer(INITIAL_STATE, { type: 'addStory', date: D, title: 'Pay off cards', stat: 'money', chapters: ['List', '', 'Pay'] });
    expect(s.stories[0].chapters).toHaveLength(2);
    const id = s.stories[0].id;
    s = reducer(s, { type: 'completeChapter', date: D, storyId: id, chapterId: '1' });
    expect(s.totalXp).toBe(100);
    s = reducer(s, { type: 'completeChapter', date: D, storyId: id, chapterId: '1' });
    expect(s.totalXp).toBe(100);
    s = reducer(s, { type: 'completeChapter', date: D, storyId: id, chapterId: '2' });
    expect(s.totalXp).toBe(700);
    expect(s.stories[0].completedOn).toBe(D);
  });
  it('ignores a story without a title or chapters', () => {
    expect(reducer(INITIAL_STATE, { type: 'addStory', date: D, title: ' ', stat: 'money', chapters: ['a'] }).stories).toHaveLength(0);
    expect(reducer(INITIAL_STATE, { type: 'addStory', date: D, title: 'x', stat: 'money', chapters: [''] }).stories).toHaveLength(0);
  });
});

describe('optional missions', () => {
  it('lists the pool minus the daily board', () => {
    const scores = { health: 50, money: 10, skills: 60, reputation: 70 };
    const opt = optionalBoard(D, scores);
    expect(opt).toHaveLength(HUSTLES.length - 3);
    const board = new Set(dailyBoard(D, scores).map((m) => m.id));
    expect(opt.some((m) => board.has(m.id))).toBe(false);
  });
  it('lapse instead of failing, and only finished missions feed the stat', () => {
    let s = reducer(INITIAL_STATE, { type: 'acceptMission', date: D, mission: HUSTLES[0], optional: true });
    s = reducer(s, { type: 'acceptMission', date: D, mission: HUSTLES[1] });
    s = reducer(s, { type: 'completeMission', date: D, id: HUSTLES[1].id });
    s = expireMissions(s, '2026-12-08');
    expect(s.missions.find((m) => m.id === HUSTLES[0].id)?.status).toBe('lapsed');
    const stats = computeStats(s, '2026-12-08');
    const sub = stats[HUSTLES[1].stat].subs.find((x) => x.key === 'missions');
    expect(sub?.value).toBeCloseTo(HUSTLES[1].xp / TARGET_MISSION_XP_30);
    expect(stats[HUSTLES[1].stat].score).toBe(Math.round((100 * HUSTLES[1].xp) / TARGET_MISSION_XP_30));
  });
  it('still fails required missions', () => {
    let s = reducer(INITIAL_STATE, { type: 'acceptMission', date: D, mission: HUSTLES[0] });
    s = expireMissions(s, '2026-12-08');
    expect(s.missions[0].status).toBe('failed');
  });
});

describe('dismissHustle', () => {
  it('removes an accepted hustle without failing it', () => {
    let s = reducer(INITIAL_STATE, { type: 'acceptMission', date: D, mission: HUSTLES[0] });
    s = reducer(s, { type: 'dismissHustle', date: D, id: HUSTLES[0].id });
    expect(s.missions).toHaveLength(0);
    expect(s.dismissed).toEqual([`${HUSTLES[0].id}@${D}`]);
  });
  it('keeps completed hustles', () => {
    let s = reducer(INITIAL_STATE, { type: 'acceptMission', date: D, mission: HUSTLES[0] });
    s = reducer(s, { type: 'completeMission', date: D, id: HUSTLES[0].id });
    s = reducer(s, { type: 'dismissHustle', date: D, id: HUSTLES[0].id });
    expect(s.missions[0].status).toBe('completed');
    expect(s.dismissed).toHaveLength(0);
  });
  it('stops removed calendar appointments coming back on the next sync', () => {
    const appt = { ...HUSTLES[0], id: 'cal:x', startsAt: '2026-12-07T15:00:00Z' };
    let s = reducer(INITIAL_STATE, { type: 'importCalendar', date: D, hustles: [appt] });
    s = reducer(s, { type: 'dismissHustle', date: D, id: 'cal:x' });
    s = reducer(s, { type: 'importCalendar', date: D, hustles: [appt] });
    expect(s.missions).toHaveLength(0);
  });
  it('forgets removals older than a week', () => {
    let s = reducer(INITIAL_STATE, { type: 'dismissHustle', date: '2026-11-20', id: 'a' });
    s = reducer(s, { type: 'dismissHustle', date: D, id: 'b' });
    expect(s.dismissed).toEqual([`b@${D}`]);
  });
});

describe('fixLocation', () => {
  it('stores and clears an address correction', () => {
    let s = reducer(INITIAL_STATE, { type: 'fixLocation', original: 'Dinner spot', address: '1 Main St, Nashville, TN' });
    expect(s.locationFixes).toEqual({ 'Dinner spot': '1 Main St, Nashville, TN' });
    s = reducer(s, { type: 'fixLocation', original: 'Dinner spot', address: '' });
    expect(s.locationFixes).toEqual({});
  });

  it('saves and clears the home address', () => {
    let s = reducer(INITIAL_STATE, { type: 'setHome', address: '  1 Main St, Nashville, TN ' });
    expect(s.homeAddress).toBe('1 Main St, Nashville, TN');
    s = reducer(s, { type: 'setHome', address: '' });
    expect(s.homeAddress).toBe('');
  });
});

describe('daily stats', () => {

  it('counts XP from missions completed today, per stat, and resets the next day', () => {
    let s = INITIAL_STATE;
    const walk = HUSTLES.find((h) => h.id === 'walk-8k')!;
    const water = HUSTLES.find((h) => h.id === 'hydrate')!;
    const call = HUSTLES.find((h) => h.id === 'call-crew')!;
    for (const m of [walk, water, call]) s = reducer(s, { type: 'acceptMission', date: D, mission: m });
    s = reducer(s, { type: 'completeMission', date: D, id: walk.id });
    s = reducer(s, { type: 'completeMission', date: D, id: water.id });
    const today = computeDaily(s, D);
    expect(today.health.xp).toBe(65);
    expect(today.health.goal).toBe(DAILY_GOAL_XP);
    expect(today.health.missions.map((m) => m.title)).toEqual([walk.title, water.title]);
    expect(today.reputation.xp).toBe(0);
    expect(computeDaily(s, '2026-03-03').health.xp).toBe(0);
  });

  it('applies Heat and keeps My Story apart as a bonus', () => {
    let s: typeof INITIAL_STATE = { ...INITIAL_STATE, heatEvents: [{ date: D, type: 'missedBill' }] };
    s = reducer(s, { type: 'acceptMission', date: D, mission: HUSTLES[0] });
    s = reducer(s, { type: 'completeMission', date: D, id: HUSTLES[0].id });
    s = reducer(s, { type: 'addStory', date: D, title: 'Run a 10k', stat: 'health', chapters: ['5k', '10k'] });
    s = reducer(s, { type: 'completeChapter', date: D, storyId: s.stories[0].id, chapterId: '1' });
    const today = computeDaily(s, D);
    expect(today.health.xp).toBe(Math.round(HUSTLES[0].xp * 0.8));
    expect(today.storyBonus).toBe(80);
  });
});

describe('editStory reorder', () => {
  it('saves the new chapter order and keeps finished chapters done', () => {
    let s = reducer(INITIAL_STATE, { type: 'addStory', date: D, title: 'Pay off cards', stat: 'money', chapters: ['List', 'Budget', 'Pay'] });
    const story = s.stories[0];
    s = reducer(s, { type: 'completeChapter', date: D, storyId: story.id, chapterId: story.chapters[0].id });
    const [a, b, c] = s.stories[0].chapters;
    s = reducer(s, { type: 'editStory', storyId: story.id, title: 'Pay off cards', stat: 'money', chapters: [c, a, b].map(({ id, title }) => ({ id, title })) });
    const after = s.stories[0].chapters;
    expect(after.map((x) => x.title)).toEqual(['Pay', 'List', 'Budget']);
    expect(after[1].doneOn).toBe(D);
    expect(after[0].doneOn).toBeUndefined();
  });
});

describe('toggleStoryCollapsed', () => {
  it('hides and shows a story\'s chapters', () => {
    let s = reducer(INITIAL_STATE, { type: 'addStory', date: D, title: 'Run a 5K', stat: 'health', chapters: ['Walk', 'Jog'] });
    const id = s.stories[0].id;
    s = reducer(s, { type: 'toggleStoryCollapsed', storyId: id });
    expect(s.stories[0].collapsed).toBe(true);
    s = reducer(s, { type: 'toggleStoryCollapsed', storyId: id });
    expect(s.stories[0].collapsed).toBe(false);
  });
});

describe('moveStory', () => {
  it('reorders unfinished stories and keeps finished ones', () => {
    let s = INITIAL_STATE;
    for (const t of ['A', 'B', 'C']) s = reducer(s, { type: 'addStory', date: D, title: t, stat: 'money', chapters: ['x'] });
    s = reducer(s, { type: 'moveStory', storyId: s.stories[0].id, toIndex: 2 });
    expect(s.stories.map((x) => x.title)).toEqual(['B', 'C', 'A']);
  });
});
