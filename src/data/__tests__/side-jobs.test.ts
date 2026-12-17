import { describe, expect, it } from 'vitest';

import { INITIAL_STATE, reducer, rollover } from '../state';

describe('side jobs stay until finished or removed', () => {
  it('finishing one removes it for good', () => {
    let s = reducer(INITIAL_STATE, { type: 'saveSideJob', title: 'Read', stat: 'skills', xp: 30 });
    const job = s.sideJobs[0];
    s = reducer(s, { type: 'startMission', date: '2026-12-17', mission: job, optional: true });
    s = rollover(s, '2026-12-18');
    expect(s.sideJobs).toHaveLength(1);
    s = reducer(s, { type: 'completeMission', date: '2026-12-18', id: job.id });
    expect(s.sideJobs).toHaveLength(0);
    expect(s.totalXp).toBe(30);
  });
  it('removing one also drops a started copy', () => {
    let s = reducer(INITIAL_STATE, { type: 'saveSideJob', title: 'Read', stat: 'skills', xp: 30 });
    const job = s.sideJobs[0];
    s = reducer(s, { type: 'startMission', date: '2026-12-17', mission: job, optional: true });
    s = reducer(s, { type: 'removeSideJob', id: job.id });
    expect(s.sideJobs).toHaveLength(0);
    expect(s.missions).toHaveLength(0);
  });
});
