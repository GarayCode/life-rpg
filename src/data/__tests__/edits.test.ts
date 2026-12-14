import { describe, expect, it } from 'vitest';

import { HUSTLES } from '@/game/missions';

import { INITIAL_STATE, reducer, withEdits } from '../state';

const D = '2026-12-13';

describe('editHustle', () => {
  it('overrides name, stat and XP, and restores on null', () => {
    const h = HUSTLES[0];
    let s = reducer(INITIAL_STATE, { type: 'editHustle', id: h.id, edit: { title: '  Run 5k ', stat: 'skills', xp: 999 } });
    expect(withEdits(h, s.hustleEdits)).toMatchObject({ id: h.id, title: 'Run 5k', stat: 'skills', xp: 200 });
    s = reducer(s, { type: 'editHustle', id: h.id, edit: null });
    expect(withEdits(h, s.hustleEdits)).toEqual(h);
  });

  it('hydrates old saves without edits', () => {
    const { hustleEdits: _, ...old } = INITIAL_STATE;
    const s = reducer(INITIAL_STATE, { type: 'hydrate', state: old as typeof INITIAL_STATE });
    expect(s.hustleEdits).toEqual({});
  });
});

describe('editStory', () => {
  const start = () => {
    let s = reducer(INITIAL_STATE, { type: 'addStory', date: D, title: 'Trade', stat: 'money', chapters: ['A', 'B', 'C'] });
    const id = s.stories[0].id;
    s = reducer(s, { type: 'completeChapter', date: D, storyId: id, chapterId: '1' });
    return { s, id };
  };

  it('renames, changes stat, drops and adds unfinished chapters, keeps finished ones', () => {
    const { s: s0, id } = start();
    const s = reducer(s0, {
      type: 'editStory',
      storyId: id,
      title: 'Build a trading strategy',
      stat: 'skills',
      chapters: [{ id: '1', title: 'A1' }, { id: '3', title: 'C' }, { title: 'D' }],
    });
    const st = s.stories[0];
    expect(st.title).toBe('Build a trading strategy');
    expect(st.stat).toBe('skills');
    expect(st.chapters.map((c) => [c.id, c.title, !!c.doneOn])).toEqual([
      ['1', 'A1', true],
      ['3', 'C', false],
      ['4', 'D', false],
    ]);
  });

  it('refuses to drop a finished chapter or leave nothing to do', () => {
    const { s, id } = start();
    expect(reducer(s, { type: 'editStory', storyId: id, title: 'T', stat: 'money', chapters: [{ id: '2', title: 'B' }] })).toBe(s);
    expect(reducer(s, { type: 'editStory', storyId: id, title: 'T', stat: 'money', chapters: [{ id: '1', title: 'A' }] })).toBe(s);
  });
});

describe('editMission', () => {
  it('edits your own active mission for today', () => {
    let s = reducer(INITIAL_STATE, {
      type: 'acceptMission',
      date: D,
      mission: { id: 'custom:x', stat: 'health', tier: 'hustle', title: 'Meal prep', xp: 40, location: 'Home' },
    });
    s = reducer(s, { type: 'editMission', date: D, id: 'custom:x', title: ' Batch cook ', stat: 'money', xp: 60, location: '' });
    expect(s.missions[0]).toMatchObject({ title: 'Batch cook', stat: 'money', xp: 60, status: 'active' });
    expect(s.missions[0].location).toBeUndefined();
  });
});

describe('uncompleteChapter', () => {
  it('reverts the chapter and takes back exactly its XP', () => {
    let s = reducer(INITIAL_STATE, { type: 'addStory', date: D, title: 'Trade', stat: 'money', chapters: ['A', 'B'] });
    const id = s.stories[0].id;
    s = reducer(s, { type: 'completeChapter', date: D, storyId: id, chapterId: '1' });
    expect(s.totalXp).toBeGreaterThan(0);
    s = reducer(s, { type: 'editStory', storyId: id, title: 'Trade', stat: 'skills', chapters: [{ id: '1', title: 'A' }, { id: '2', title: 'B' }] });
    s = reducer(s, { type: 'uncompleteChapter', storyId: id, chapterId: '1' });
    expect(s.stories[0].chapters[0]).toEqual({ id: '1', title: 'A' });
    expect(s.totalXp).toBe(0);
    expect(s.statXp.money).toBe(0);
    expect(s.statXp.skills).toBe(0);
  });
});

describe('side jobs', () => {
  it('adds, edits and removes your own side jobs', () => {
    let s = reducer(INITIAL_STATE, { type: 'saveSideJob', title: ' Read 10 pages ', stat: 'skills', xp: 30 });
    const id = s.sideJobs[0].id;
    expect(id.startsWith('side:')).toBe(true);
    expect(s.sideJobs[0]).toMatchObject({ title: 'Read 10 pages', stat: 'skills', xp: 30 });
    s = reducer(s, { type: 'saveSideJob', id, title: 'Read 20 pages', stat: 'skills', xp: 500 });
    expect(s.sideJobs[0]).toMatchObject({ id, title: 'Read 20 pages', xp: 200 });
    s = reducer(s, { type: 'removeSideJob', id });
    expect(s.sideJobs).toEqual([]);
  });
});
