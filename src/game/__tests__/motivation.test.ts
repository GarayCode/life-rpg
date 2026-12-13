import { describe, expect, it } from 'vitest';

import { MOTIVATIONS, motivationFor } from '../motivation';

describe('daily motivation', () => {
  it('is stable within a day and changes the next day', () => {
    expect(motivationFor('2026-12-13')).toBe(motivationFor('2026-12-13'));
    expect(motivationFor('2026-12-14')).not.toBe(motivationFor('2026-12-13'));
  });
  it('cycles through every line before repeating', () => {
    const seen = new Set<string>();
    for (let i = 0; i < MOTIVATIONS.length; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      seen.add(motivationFor(d).lead);
    }
    expect(seen.size).toBe(MOTIVATIONS.length);
  });
});
