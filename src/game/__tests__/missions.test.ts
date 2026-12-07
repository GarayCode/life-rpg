import { describe, expect, it } from 'vitest';

import { dailyBoard } from '../missions';

describe('dailyBoard', () => {
  it('offers 3 distinct hustles, 2 for the weakest stat', () => {
    const board = dailyBoard('2026-12-07', { health: 80, money: 20, skills: 60, reputation: 70 });
    expect(board).toHaveLength(3);
    expect(new Set(board.map((m) => m.id)).size).toBe(3);
    expect(board.filter((m) => m.stat === 'money')).toHaveLength(2);
  });
  it('is stable for a given day', () => {
    const s = { health: 50, money: 50, skills: null, reputation: 50 };
    expect(dailyBoard('2026-12-07', s)).toEqual(dailyBoard('2026-12-07', s));
  });
});
