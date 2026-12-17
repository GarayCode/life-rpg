import type { StatKey } from '@/hud/palette';
import { supabase } from '@/lib/supabase';

export type SuggestResult = { ok: true; chapters: string[] } | { ok: false; message: string };

/** Trims, drops blanks and duplicates, keeps at most five. */
export function cleanChapters(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of raw) {
    const s = String(c ?? '').trim().replace(/\.$/, '');
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
  }
  return out.slice(0, 5);
}

const MESSAGES: Record<string, string> = {
  not_configured: "Suggestions aren't set up yet. Add your chapters below.",
  daily_limit: "You've used today's suggestions. Add your chapters below.",
  goal_too_short: 'Type a goal first, then tap Suggest chapters.',
};
const FALLBACK = "Couldn't get suggestions right now. Add your chapters below.";

/** Asks the suggest-chapters Edge Function (Claude) for 3 to 5 chapters. Never throws. */
export async function suggestChapters(goal: string, stat: StatKey): Promise<SuggestResult> {
  if (goal.trim().length < 3) return { ok: false, message: MESSAGES.goal_too_short };
  if (!supabase) return { ok: false, message: MESSAGES.not_configured };
  try {
    const { data, error } = await supabase.functions.invoke('suggest-chapters', { body: { goal: goal.trim(), stat } });
    if (error) {
      let code = '';
      const ctx = (error as { context?: unknown }).context;
      if (ctx instanceof Response) code = (await ctx.json().catch(() => ({})))?.error ?? '';
      return { ok: false, message: MESSAGES[code] ?? FALLBACK };
    }
    const chapters = cleanChapters(data?.chapters);
    return chapters.length ? { ok: true, chapters } : { ok: false, message: FALLBACK };
  } catch {
    return { ok: false, message: FALLBACK };
  }
}
