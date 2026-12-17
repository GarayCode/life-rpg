import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: null }));

import { cleanChapters, suggestChapters } from '../suggest-chapters';

describe('cleanChapters', () => {
  it('trims, drops blanks, duplicates and trailing periods, keeps five', () => {
    expect(cleanChapters([' List cards. ', '', 'list cards', 'Pay smallest', 'A', 'B', 'C', 'D'])).toEqual(['List cards', 'Pay smallest', 'A', 'B', 'C']);
  });
  it('returns nothing for non-arrays', () => {
    expect(cleanChapters(undefined)).toEqual([]);
  });
});

describe('suggestChapters', () => {
  it('asks for a goal first', async () => {
    expect(await suggestChapters(' ', 'money')).toEqual({ ok: false, message: expect.stringContaining('Type a goal') });
  });
  it('falls back to manual entry when Supabase is not set up', async () => {
    expect(await suggestChapters('Run a marathon', 'health')).toEqual({ ok: false, message: expect.stringContaining("aren't set up") });
  });
});
