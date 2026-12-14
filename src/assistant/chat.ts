import type { Dispatch } from 'react';

import { addDays } from '@/data/dates';
import { isCarryable, type Action, type GameState } from '@/data/state';
import type { Mission, Priority } from '@/game/missions';
import { supabase } from '@/lib/supabase';
import { formatDay, formatHM, parseQuickAdd } from '@/todo/quick-add';

import { timeOf } from './briefing';

export type ChatTurn = { role: 'user' | 'assistant'; text: string };

/** What the assistant can do to your board. `ref` points at a mission from the context list (m1, m2, …). */
export type AssistantAction =
  | { type: 'add'; title: string; day: string; time?: string; priority?: Priority; subtasks: string[] }
  | { type: 'reschedule'; ref: string; day: string; time?: string }
  | { type: 'breakdown'; ref: string; subtasks: string[] }
  | { type: 'priority'; ref: string; priority: Priority };

export type ChatResult = { ok: true; reply: string; actions: AssistantAction[] } | { ok: false; message: string };

const HORIZON_DAYS = 14;
const MAX_MISSIONS = 40;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const PRIORITIES: Priority[] = ['high', 'med', 'low'];

/** Open missions from today through the next two weeks, each with a short ref the model can point at. */
export function chatContext(state: GameState, today: string) {
  const last = addDays(today, HORIZON_DAYS);
  const ms = state.missions
    .filter((m) => m.status === 'active' && m.acceptedOn >= today && m.acceptedOn <= last)
    .sort((a, b) => a.acceptedOn.localeCompare(b.acceptedOn) || (timeOf(a) ?? '99').localeCompare(timeOf(b) ?? '99'))
    .slice(0, MAX_MISSIONS);
  const refs = new Map<string, Mission>(ms.map((m, i) => [`m${i + 1}`, m]));
  const missions = [...refs].map(([ref, m]) => ({
    ref,
    title: m.title,
    day: m.acceptedOn,
    time: timeOf(m) ?? '',
    priority: m.priority ?? '',
    calendar: m.id.startsWith('cal:'),
    subtasks: (m.subtasks ?? []).map((s) => s.title),
  }));
  return { refs, missions };
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, 8) : []);

/** Keeps only well-formed actions that point at real missions. */
export function cleanActions(raw: unknown, refs: ReadonlyMap<string, unknown>, today: string): AssistantAction[] {
  if (!Array.isArray(raw)) return [];
  const out: AssistantAction[] = [];
  for (const a of raw.slice(0, 10)) {
    const type = str(a?.type);
    const day = DAY_RE.test(str(a?.day)) && str(a?.day) >= today ? str(a?.day) : '';
    const time = TIME_RE.test(str(a?.time)) ? str(a?.time) : undefined;
    const priority = PRIORITIES.includes(a?.priority) ? (a.priority as Priority) : undefined;
    const ref = str(a?.ref);
    if (type === 'add' && str(a?.title)) out.push({ type, title: str(a.title).slice(0, 120), day: day || today, time, priority, subtasks: list(a?.subtasks) });
    else if (type === 'reschedule' && refs.has(ref) && (day || time)) out.push({ type, ref, day, time });
    else if (type === 'breakdown' && refs.has(ref) && list(a?.subtasks).length) out.push({ type, ref, subtasks: list(a.subtasks) });
    else if (type === 'priority' && refs.has(ref) && priority) out.push({ type, ref, priority });
  }
  return out;
}

/** One line per action, for the chat log. */
export function describeAction(a: AssistantAction, refs: ReadonlyMap<string, Mission>, today: string): string {
  const name = 'ref' in a ? `"${refs.get(a.ref)?.title ?? 'mission'}"` : '';
  switch (a.type) {
    case 'add':
      return `Added "${a.title}" · ${formatDay(a.day, today)}${a.time ? ` ${formatHM(a.time)}` : ''}${a.subtasks.length ? ` · ☑ ${a.subtasks.length}` : ''}`;
    case 'reschedule':
      return `Moved ${name} to ${[a.day ? formatDay(a.day, today) : null, a.time ? formatHM(a.time) : null].filter(Boolean).join(' ')}`;
    case 'breakdown':
      return `Broke ${name} into ${a.subtasks.length} steps`;
    case 'priority':
      return `Set ${name} to ${a.priority === 'med' ? 'medium' : a.priority} priority`;
  }
}

/** Applies the actions to the board. Calendar events and routine copies keep their day; only your own to-dos move days. */
export function applyActions(actions: AssistantAction[], refs: ReadonlyMap<string, Mission>, today: string, dispatch: Dispatch<Action>): string[] {
  const done: string[] = [];
  actions.forEach((a, i) => {
    if (a.type === 'add') {
      dispatch({
        type: 'addTodo',
        date: today,
        on: a.day,
        mission: {
          id: `custom:${Date.now().toString(36)}${i}`,
          stat: parseQuickAdd(a.title, today)?.stat ?? 'skills',
          tier: 'hustle',
          title: a.title,
          xp: parseQuickAdd(a.title, today)?.xp ?? 30,
          ...(a.time ? { dueTime: a.time } : {}),
          ...(a.priority ? { priority: a.priority } : {}),
          ...(a.subtasks.length ? { subtasks: a.subtasks.map((t, n) => ({ id: `${n + 1}`, title: t })) } : {}),
        },
      });
      return done.push(describeAction(a, refs, today));
    }
    const m = refs.get(a.ref);
    if (!m) return;
    if (a.type === 'reschedule') {
      const moveDay = a.day && a.day !== m.acceptedOn;
      if (moveDay && !isCarryable(m)) return done.push(`Left "${m.title}" on its day: only your own to-dos can move days.`);
      if (moveDay) {
        const { acceptedOn: _a, dueOn: _d, status: _s, focus: _f, ...rest } = m;
        dispatch({ type: 'removeTodo', on: m.acceptedOn, id: m.id });
        dispatch({ type: 'addTodo', date: today, on: a.day, mission: { ...rest, ...(a.time ? { dueTime: a.time } : {}) } });
      } else if (a.time && !m.startsAt) {
        dispatch({ type: 'updateMission', date: m.acceptedOn, id: m.id, patch: { dueTime: a.time } });
      } else return done.push(`Left "${m.title}" as is: calendar events keep the time set in your calendar.`);
      return done.push(describeAction(a, refs, today));
    }
    if (a.type === 'breakdown') {
      const have = new Set((m.subtasks ?? []).map((s) => s.title.toLowerCase()));
      a.subtasks.filter((t) => !have.has(t.toLowerCase())).forEach((title) => dispatch({ type: 'addSubtask', date: m.acceptedOn, id: m.id, title }));
      return done.push(describeAction(a, refs, today));
    }
    dispatch({ type: 'updateMission', date: m.acceptedOn, id: m.id, patch: { priority: a.priority } });
    done.push(describeAction(a, refs, today));
  });
  return done;
}

const NOT_SET_UP =
  'Chat needs its server function set up. Until then I can only add missions, like "add gym tomorrow 6am".';
const MESSAGES: Record<string, string> = {
  not_configured: NOT_SET_UP,
  daily_limit: "You've used today's assistant messages. Quick add still works.",
};
const FALLBACK = "Couldn't reach the assistant right now. Try again in a minute.";

/** Without the server, "add …" still works through the quick-add parser. */
export function localReply(text: string, today: string): ChatResult {
  const q = parseQuickAdd(text.replace(/^\s*(please\s+)?(add|remind me to|new mission:?)\s+/i, ''), today);
  if (/^\s*(please\s+)?(add|remind me to|new mission)\b/i.test(text) && q && !q.recurrence) {
    return {
      ok: true,
      reply: 'Done.',
      actions: [{ type: 'add', title: q.title, day: q.on, time: q.dueTime, priority: q.priority, subtasks: q.subtasks }],
    };
  }
  return { ok: false, message: NOT_SET_UP };
}

/** Sends the conversation and your open missions to the assistant-chat Edge Function (Claude). Never throws. */
export async function askAssistant(history: ChatTurn[], state: GameState, today: string, now: Date): Promise<ChatResult & { refs: Map<string, Mission> }> {
  const { refs, missions } = chatContext(state, today);
  const last = history[history.length - 1]?.text ?? '';
  if (!supabase) return { ...localReply(last, today), refs };
  try {
    const { data, error } = await supabase.functions.invoke('assistant-chat', {
      body: {
        messages: history.slice(-12).map((t) => ({ role: t.role, content: t.text.slice(0, 1000) })),
        context: {
          today,
          weekday: now.toLocaleDateString('en-US', { weekday: 'long' }),
          now: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
          missions,
        },
      },
    });
    if (error) {
      let code = '';
      const ctx = (error as { context?: unknown }).context;
      if (ctx instanceof Response) code = (await ctx.json().catch(() => ({})))?.error ?? '';
      if (code === 'not_configured') return { ...localReply(last, today), refs };
      return { ok: false, message: MESSAGES[code] ?? FALLBACK, refs };
    }
    const reply = str(data?.reply) || 'Done.';
    return { ok: true, reply, actions: cleanActions(data?.actions, refs, today), refs };
  } catch {
    return { ok: false, message: FALLBACK, refs };
  }
}
