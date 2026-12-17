import { addDays } from '@/data/dates';
import type { Priority, Recurrence } from '@/game/missions';
import type { StatKey } from '@/hud/palette';

import { weekday } from './recurrence';

export type QuickAdd = {
  title: string;
  /** The day it's due (YYYY-MM-DD). For routines, the first day it runs. */
  on: string;
  dueTime?: string;
  remindBefore?: number;
  priority?: Priority;
  stat: StatKey;
  xp: number;
  recurrence?: Recurrence;
  subtasks: string[];
};

const DAYS: Record<string, number> = {
  sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
};
const DAY_RE = Object.keys(DAYS).sort((a, b) => b.length - a.length).join('|');

const STAT_WORDS: Record<StatKey, RegExp> = {
  health: /\b(gym|run|running|walk|workout|work out|lift|yoga|swim|bike|cardio|sleep|bed|doctor|dentist|meal|cook|water|stretch|meditate|steps|health|hike)\b/i,
  money: /\b(pay|bill|bills|rent|budget|save|savings|invest|bank|tax|taxes|invoice|money|spend|grocer(?:y|ies)|cash|debt|card)\b/i,
  skills: /\b(study|learn|read|practice|course|class|code|coding|write|writing|homework|lesson|book|piano|guitar|language|skill)\b/i,
  reputation: /\b(call|meet|text|email|friend|friends|mom|dad|family|date|party|birthday|crew|volunteer|help|thank|team|lunch with|dinner with)\b/i,
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, sixty: 60,
};

/**
 * Rewrites how people say things (dictation output) into the typed shorthand the parser reads:
 * "6 p.m." → "6pm", "six o'clock" → "at 6", "high priority" → "!high", "half past 7" → "7:30", "an hour" → "1 h".
 */
export function normalizeSpoken(input: string): string {
  let t = ` ${input} `;
  t = t.replace(/\b(fifteen|twenty|thirty|forty-five|forty|sixty|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi, (w) => String(NUMBER_WORDS[w.toLowerCase()]));
  t = t.replace(/\b([ap])\.\s?m\.?/gi, '$1m');
  t = t.replace(/\b(\d{1,2})\s+(\d{2})\s*([ap]m)\b/gi, '$1:$2$3');
  t = t.replace(/\bhalf past (\d{1,2})\b/gi, '$1:30');
  t = t.replace(/\bquarter past (\d{1,2})\b/gi, '$1:15');
  t = t.replace(/\b(\d{1,2}) o'?clock\b/gi, 'at $1');
  t = t.replace(/\bat at\b/gi, 'at');
  t = t.replace(/\b(?:an|one) hour\b/gi, '1 h');
  t = t.replace(/\b(?:with |as )?(?:a )?(high|top|medium|med|low) priority\b/gi, (_, p: string) => `!${p.toLowerCase() === 'top' ? 'high' : p.toLowerCase().slice(0, 3) === 'med' ? 'med' : p.toLowerCase()}`);
  t = t.replace(/\bpriority (high|medium|low)\b/gi, (_, p: string) => `!${p.toLowerCase().slice(0, 3) === 'med' ? 'med' : p.toLowerCase()}`);
  t = t.replace(/\b(?:it'?s |it is )?(?:really |very )?important\b/gi, '!high');
  t = t.replace(/\bevery week ?day\b/gi, 'every weekday');
  t = t.replace(/\bevery other day\b/gi, 'every 2 days');
  t = t.replace(/\b(?:a|the) day after tomorrow\b/gi, 'in 2 days');
  t = t.replace(/\b(?:for |in )?(money|health|skills|reputation) stat\b/gi, '#$1');
  t = t.replace(/\b(?:with )?(?:a )?(?:checklist|list) of\b/gi, ':');
  t = t.replace(/\s+:/g, ':');
  return t.trim();
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Next date on `day` (0 = Sunday), today included unless `strictlyAfter`. */
function nextWeekday(today: string, day: number, strictlyAfter: boolean): string {
  let diff = (day - weekday(today) + 7) % 7;
  if (diff === 0 && strictlyAfter) diff = 7;
  return addDays(today, diff);
}

function to24(h: number, m: number, ampm?: string): string | undefined {
  if (ampm) {
    const pm = ampm.startsWith('p');
    if (h < 1 || h > 12) return undefined;
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  if (h > 23 || m > 59) return undefined;
  return `${pad(h)}:${pad(m)}`;
}

/**
 * Turns "gym tomorrow 6am !high" into a mission. Understands days (today, tomorrow, friday,
 * next mon, in 3 days, 12/20), times (6am, 6:30pm, 18:00, at 7, noon, tonight), priority (!high, p1, !!!),
 * repeats (daily, every weekday, every mon wed, every 3 days, weekly), reminders (remind 30m before),
 * a stat (#money, or guessed from words like gym/pay/study/call) and a checklist after ": " (milk, eggs).
 */
export function parseQuickAdd(input: string, today: string): QuickAdd | null {
  let text = ` ${normalizeSpoken(input.trim())} `;
  if (!text.trim()) return null;
  const take = (re: RegExp) => {
    const m = text.match(re);
    if (m) text = text.replace(re, ' ');
    return m;
  };

  // Checklist after the first ": " that isn't part of a time.
  let subtasks: string[] = [];
  const colon = text.search(/:\s/);
  if (colon >= 0) {
    subtasks = text.slice(colon + 1).split(/,|;|\band\b/).map((s) => s.trim()).filter(Boolean);
    text = text.slice(0, colon) + ' ';
  }

  // Priority
  let priority: Priority | undefined;
  if (take(/\s(?:!high|!h|!1|p1|!!!|urgent|asap)(?=\s)/i)) priority = 'high';
  else if (take(/\s(?:!med(?:ium)?|!m|!2|p2|!!)(?=\s)/i)) priority = 'med';
  else if (take(/\s(?:!low|!l|!3|p3|!)(?=\s)/i)) priority = 'low';

  // Stat tag
  let stat: StatKey | undefined;
  const tag = take(/\s#(health|money|skills|reputation|rep)(?=\s)/i);
  if (tag) stat = tag[1].toLowerCase() === 'rep' ? 'reputation' : (tag[1].toLowerCase() as StatKey);

  // Reminder
  let remindBefore: number | undefined;
  const rem = take(/\s(?:remind(?: me)?|reminder)(?:\s+(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hours?)(?:\s+before)?)?(?=\s)/i);
  if (rem) remindBefore = rem[1] ? Number(rem[1]) * (rem[2].toLowerCase().startsWith('h') ? 60 : 1) : 15;
  if (take(/\sno remind(?:er)?(?=\s)/i)) remindBefore = -1;

  // Repeats
  let recurrence: Recurrence | undefined;
  let weeklyDays: number[] | undefined;
  if (take(/\s(?:every\s?day|daily|each day)(?=\s)/i)) recurrence = { kind: 'daily' };
  else if (take(/\s(?:every weekday|weekdays|each weekday)(?=\s)/i)) recurrence = { kind: 'weekdays' };
  else if (take(/\s(?:every weekend|weekends)(?=\s)/i)) recurrence = { kind: 'weekly', days: [0, 6] };
  else {
    const n = take(/\severy (\d+) days?(?=\s)/i);
    if (n) recurrence = { kind: 'interval', every: Math.max(1, Number(n[1])) };
    else {
      const list = take(new RegExp(`\\s(?:every|each|on)\\s+((?:(?:${DAY_RE})\\b(?:\\s*(?:,|and|&|/)?\\s*))+)(?=\\s)`, 'i'));
      if (list && /every|each/i.test(list[0])) {
        weeklyDays = [...new Set(list[1].toLowerCase().match(new RegExp(DAY_RE, 'g'))!.map((d) => DAYS[d]))];
        recurrence = { kind: 'weekly', days: weeklyDays };
      } else if (list) {
        // "on friday" is a single day, not a repeat: put it back for the date pass.
        text = ` ${list[1]} ${text}`;
      }
    }
  }
  const weekly = take(/\s(?:weekly|every week)(?=\s)/i);

  // Date
  let on = today;
  let tonight = false;
  if (take(/\stonight(?=\s)/i)) tonight = true;
  if (take(/\s(?:tomorrow|tmrw|tmr|tmrrw)(?=\s)/i)) on = addDays(today, 1);
  else if (take(/\stoday(?=\s)/i)) on = today;
  else {
    const inN = take(/\sin (\d+) (days?|weeks?)(?=\s)/i);
    const next = !inN && take(new RegExp(`\\snext (${DAY_RE})(?=\\s)`, 'i'));
    const day = !inN && !next && take(new RegExp(`\\s(?:on\\s+)?(${DAY_RE})(?=\\s)`, 'i'));
    const md = !inN && !next && !day && take(/\s(?:on\s+)?(\d{1,2})\/(\d{1,2})(?=\s)/);
    if (inN) on = addDays(today, Number(inN[1]) * (inN[2].toLowerCase().startsWith('w') ? 7 : 1));
    else if (next) on = nextWeekday(today, DAYS[next[1].toLowerCase()], true);
    else if (day) on = nextWeekday(today, DAYS[day[1].toLowerCase()], false);
    else if (md) {
      const y = Number(today.slice(0, 4));
      let d = `${y}-${pad(Number(md[1]))}-${pad(Number(md[2]))}`;
      if (Number.isNaN(Date.parse(d))) d = today;
      else if (d < today) d = `${y + 1}${d.slice(4)}`;
      on = d;
    }
  }
  if (weekly && !recurrence) recurrence = { kind: 'weekly', days: [weekday(on)] };
  if (recurrence?.kind === 'weekly' && on === today && !recurrence.days.includes(weekday(today))) {
    // Start on the first scheduled day.
    on = [...Array(7).keys()].map((i) => addDays(today, i)).find((d) => recurrence.days.includes(weekday(d))) ?? today;
  }

  // Time
  let dueTime: string | undefined;
  const ampm = take(/\s(?:at\s+|@\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)(?=\s)/i);
  if (ampm) dueTime = to24(Number(ampm[1]), Number(ampm[2] ?? 0), ampm[3].toLowerCase());
  else {
    const h24 = take(/\s(?:at\s+|@\s*)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/);
    if (h24) dueTime = to24(Number(h24[1]), Number(h24[2]));
    else {
      const at = take(/\s(?:at|@)\s*(\d{1,2})(?=\s)/i);
      if (at) {
        const h = Number(at[1]);
        // "at 6" means 6pm in the evening sense unless it's clearly morning-ish (8-11) or already 24h.
        dueTime = h >= 1 && h <= 7 ? to24(h + 12, 0) : to24(h, 0);
      } else if (take(/\s(?:at\s+)?noon(?=\s)/i)) dueTime = '12:00';
      else if (take(/\s(?:at\s+)?midnight(?=\s)/i)) dueTime = '23:59';
      else if (take(/\s(?:in the )?morning(?=\s)/i)) dueTime = '09:00';
      else if (take(/\s(?:this )?afternoon(?=\s)/i)) dueTime = '15:00';
      else if (take(/\s(?:this )?evening(?=\s)/i)) dueTime = '18:00';
      else if (tonight) dueTime = '20:00';
    }
  }
  if (dueTime && remindBefore === undefined) remindBefore = 15;

  const title = text.replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '').trim();
  if (!title) return null;
  const guessed = (Object.keys(STAT_WORDS) as StatKey[]).find((k) => STAT_WORDS[k].test(title));
  return {
    title: title[0].toUpperCase() + title.slice(1),
    on,
    ...(dueTime ? { dueTime } : {}),
    ...(remindBefore !== undefined && remindBefore >= 0 && dueTime ? { remindBefore } : {}),
    ...(priority ? { priority } : {}),
    stat: stat ?? guessed ?? 'skills',
    xp: priority === 'high' ? 60 : priority === 'low' ? 25 : 40,
    ...(recurrence ? { recurrence } : {}),
    subtasks,
  };
}

/** "6:00 PM" from "18:00". */
export function formatHM(hm: string): string {
  const [h, m] = hm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${pad(m)} ${ap}`;
}

/** "Today", "Tomorrow", "Fri Dec 19". */
export function formatDay(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
