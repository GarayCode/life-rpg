import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { addDays, localToday } from '@/data/dates';
import type { StoryMissionInput } from '@/data/state';
import { useGame } from '@/data/store';
import type { Story, StoryPlan } from '@/game/missions';
import {
  checkpointChapters,
  daysBetween,
  fmtAmount,
  missionsThisWeek,
  pacing,
  paceWarning,
  planSummary,
  suggestMissions,
  type MissionIdea,
  type PlanStatus,
} from '@/game/story-plan';
import { HEADER_FONT, HUD, type StatKey } from '@/hud/palette';
import { PopupActions } from '@/hud/popup';
import { StatIcon } from '@/hud/stat-icon';
import { TAP_TARGET, TYPE } from '@/hud/type';
import { Bar, Button, ENTRY_CARD, Field, ITEM_TITLE, T } from '@/hud/ui';
import { describeRule } from '@/todo/recurrence';
import { FormModal } from '@/todo/form-modal';

/** "Wed, Jan 13, 2027" */
export const longDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** "2027-01-13", "Jan 13, 2027", "1/13/2027" → YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return Number.isNaN(Date.parse(t)) ? null : t;
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? null : localToday(new Date(ms));
}

const num = (s: string) => {
  const n = Number(s.replace(/[$,\s]/g, ''));
  return s.trim() && Number.isFinite(n) ? n : NaN;
};

const QUICK = [
  { label: '2 wks', days: 14 },
  { label: '4 wks', days: 28 },
  { label: '3 mo', days: 91 },
  { label: '6 mo', days: 182 },
];
const UNITS = ['lb', '$', 'kg'];

function guessUnit(title: string, stat: StatKey): string {
  const t = title.toLowerCase();
  if (/\bkg\b|kilo/.test(t)) return 'kg';
  if (/\blbs?\b|pound|lose|weight/.test(t)) return 'lb';
  if (/\$|save|saving|debt|pay off|budget/.test(t) || stat === 'money') return '$';
  return stat === 'health' ? 'lb' : '';
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      hitSlop={4}
      style={{
        borderWidth: 1,
        borderColor: on ? HUD.pink : HUD.panelEdge,
        backgroundColor: on ? 'rgba(255,45,149,0.15)' : 'transparent',
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 6,
      }}>
      <Text style={{ color: on ? HUD.text : HUD.muted, ...TYPE.caption, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Check({ on, label, sub, onPress }: { on: boolean; label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: TAP_TARGET }}>
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 4,
          borderWidth: 1.5,
          borderColor: on ? HUD.action : HUD.muted,
          backgroundColor: on ? HUD.action : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {on ? <Text style={{ color: HUD.bg, fontWeight: '800', fontSize: 13 }}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T variant="label" color={on ? HUD.text : HUD.muted}>
          {label}
        </T>
        <T muted variant="caption">
          {sub}
        </T>
      </View>
    </Pressable>
  );
}

export type PlanDraft = {
  plan: Pick<StoryPlan, 'unit' | 'start' | 'target' | 'endsOn' | 'mode'>;
  missions: StoryMissionInput[];
} | null;

/**
 * The "hit a number by a date" part of the New Story form: now → target, end date, the weekly pace,
 * and suggested daily missions. Reports a ready plan (or null while incomplete) through `onChange`.
 */
export function PlanFields({ title, stat, onChange }: { title: string; stat: StatKey; onChange: (d: PlanDraft) => void }) {
  const { today } = useGame();
  const [now, setNow] = useState('');
  const [target, setTarget] = useState('');
  // The unit follows the goal's wording and stat until you pick one yourself.
  const [picked, setUnit] = useState<string | null>(null);
  const unit = picked ?? guessUnit(title, stat);
  const [endText, setEndText] = useState('');
  const [picks, setPicks] = useState<Record<string, boolean>>({});
  const [own, setOwn] = useState('');

  const start = num(now);
  const goal = num(target);
  const endsOn = parseDate(endText);
  const dateOk = !!endsOn && endsOn > today;
  const numsOk = Number.isFinite(start) && Number.isFinite(goal) && start !== goal;
  const draft = numsOk && dateOk ? { unit, start, target: goal, startsOn: today, endsOn: endsOn! } : null;
  const pace = draft ? pacing(draft) : null;
  const warn = draft ? paceWarning(draft) : null;
  const ideas: MissionIdea[] = suggestMissions({ title, stat, unit, start: numsOk ? start : 0, target: numsOk ? goal : 1, perWeek: pace?.perWeek ?? 0 });
  const extra: MissionIdea[] = own.trim() ? [{ title: own.trim(), stat, xp: 30, rule: { kind: 'daily' }, on: true }] : [];
  const chosen = [...ideas.filter((m) => picks[m.title] ?? m.on), ...extra];

  const key = draft ? JSON.stringify([draft, chosen.map((m) => [m.title, m.deposit])]) : '';
  useEffect(() => {
    if (!draft) return onChange(null);
    onChange({
      plan: { unit: draft.unit, start: draft.start, target: draft.target, endsOn: draft.endsOn, mode: unit === '$' && goal > start ? 'total' : 'reading' },
      missions: chosen.map(({ on: _, ...m }) => m),
    });
    // `key` captures everything the draft depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const quickOn = (days: number) => endsOn === addDays(today, days - 1);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {[...UNITS, ...(UNITS.includes(unit) || !unit ? [] : [unit])].map((u) => (
          <Chip key={u} label={u} on={unit === u} onPress={() => setUnit(u)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field label={`Now (${unit})`} placeholder={unit === '$' ? '0' : '185'} value={now} onChangeText={setNow} keyboardType="decimal-pad" />
        <Field label={`Target (${unit})`} placeholder={unit === '$' ? '1000' : '175'} value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
      </View>
      <Field label="End date · required" placeholder="Jan 14, 2027" value={endText} onChangeText={setEndText} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {QUICK.map((q) => (
          <Chip key={q.label} label={q.label} on={quickOn(q.days)} onPress={() => setEndText(longDate(addDays(today, q.days - 1)))} />
        ))}
      </View>
      {endText.trim() && !dateOk ? (
        <T variant="caption" color={HUD.heat}>
          {endsOn ? 'Pick a date after today.' : 'Use a date like Jan 14, 2027.'}
        </T>
      ) : null}

      {draft && pace ? (
        <View style={{ borderWidth: 1, borderColor: HUD.header, backgroundColor: 'rgba(255,223,128,0.06)', borderRadius: 8, padding: 12, gap: 4 }}>
          <T variant="micro" bold color={HUD.header}>
            THE PLAN
          </T>
          <T variant="label">
            {fmtAmount(pace.total, unit)} in {pace.days % 7 === 0 ? `${pace.weeks} weeks` : `${pace.days} days`} =
          </T>
          <Text style={{ color: HUD.header, fontFamily: HEADER_FONT, fontSize: 28, lineHeight: 34 }}>{fmtAmount(pace.perWeek, unit)} / week</Text>
          <T muted variant="caption">
            ≈ {unit === '$' ? `$${pace.perDay.toFixed(2)}` : `${pace.perDay < 1 ? pace.perDay.toFixed(2) : fmtAmount(pace.perDay, '')} ${unit}`} a day
          </T>
          {warn ? (
            <Text style={{ color: HUD.xp, ...TYPE.caption }}>
              ⚠ {warn.text}{' '}
              <Text style={{ textDecorationLine: 'underline', fontWeight: '700' }} onPress={() => setEndText(longDate(addDays(today, warn.weeks * 7 - 1)))}>
                Make it {warn.weeks} weeks?
              </Text>
            </Text>
          ) : null}
        </View>
      ) : null}

      {draft && ideas.length ? (
        <View style={{ gap: 2 }}>
          <T muted variant="caption">
            Daily missions to get there · suggested
          </T>
          {ideas.map((m) => {
            const on = picks[m.title] ?? m.on;
            return (
              <Check
                key={m.title}
                on={on}
                label={m.title}
                sub={`${describeRule(m.rule)} · ${m.xp} XP${m.deposit ? ` · logs $${m.deposit}` : ''}`}
                onPress={() => setPicks((p) => ({ ...p, [m.title]: !on }))}
              />
            );
          })}
        </View>
      ) : null}
      <Field label="Add my own daily mission (optional)" placeholder="Meal prep Sunday" value={own} onChangeText={setOwn} />

      {draft ? (
        <View style={{ gap: 2 }}>
          <T muted variant="caption">
            Chapters · one per week, filled in for you
          </T>
          <T variant="caption" color={HUD.text}>
            {checkpointChapters(draft)
              .map((c) => c.title)
              .join('  ·  ')}
          </T>
        </View>
      ) : null}
    </View>
  );
}

const STATUS: Record<PlanStatus, { label: string; color: string }> = {
  ahead: { label: 'AHEAD', color: HUD.success },
  on: { label: 'ON PACE', color: HUD.success },
  behind: { label: 'BEHIND', color: HUD.xp },
  late: { label: 'PAST END DATE', color: HUD.health },
  done: { label: 'TARGET HIT', color: HUD.success },
};

function Pill({ status }: { status: PlanStatus }) {
  const s = STATUS[status];
  return (
    <View style={{ borderWidth: 1, borderColor: s.color, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text style={{ color: s.color, ...TYPE.micro, fontWeight: '700' }}>{s.label}</Text>
    </View>
  );
}

/** A progress bar with a thin yellow tick where you should be by today. */
function MarkedBar({ value, marker, color, height = 12 }: { value: number; marker?: number; color: string; height?: number }) {
  return (
    <View style={{ position: 'relative', justifyContent: 'center' }}>
      <Bar value={value} color={color} height={height} />
      {marker !== undefined ? (
        <View style={{ position: 'absolute', left: `${Math.max(0, Math.min(1, marker)) * 100}%`, top: -3, bottom: -3, width: 2, backgroundColor: HUD.header }} />
      ) : null}
    </View>
  );
}

function daysLeftLabel(n: number) {
  if (n < 0) return 'ended';
  if (n === 0) return 'ends today';
  return `${n} day${n === 1 ? '' : 's'} left`;
}

/** Log a weigh-in (enter the new number) or a deposit (add an amount). */
function CheckInModal({ story, onClose }: { story: Story; onClose: () => void }) {
  const { today, dispatch } = useGame();
  const plan = story.plan!;
  const adding = plan.mode === 'total';
  const [text, setText] = useState('');
  const v = num(text);
  const current = planSummary(plan, today).current;
  const ok = Number.isFinite(v) && (!adding || v > 0);
  const save = () => {
    dispatch({ type: 'logStoryProgress', date: today, storyId: story.id, value: adding ? current + v : v });
    onClose();
  };
  return (
    <FormModal title={adding ? 'Add deposit' : 'Log check-in'} onClose={onClose}>
      <View style={{ gap: 10 }}>
        <T muted variant="caption">
          {adding ? `Saved so far: ${fmtAmount(current, plan.unit)}.` : `Last: ${fmtAmount(current, plan.unit)}. Enter today's number.`}
        </T>
        <Field
          label={adding ? `Amount (${plan.unit})` : `Today (${plan.unit})`}
          placeholder={adding ? '50' : String(current)}
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          autoFocus
        />
        <PopupActions confirmLabel="Save" onConfirm={save} onCancel={onClose} disabled={!ok} />
      </View>
    </FormModal>
  );
}

/**
 * A story with a plan. Compact: one line for this week plus a thin bar. Expanded: the full status
 * (timeline, result and missions this week, re-pace notice, check-in) above `children` (the chapters).
 */
export function StoryPlanCard({
  story,
  onToggle,
  actions,
  children,
}: {
  story: Story;
  onToggle: () => void;
  /** Edit / Remove links. */
  actions: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { state, today, dispatch } = useGame();
  const [checkIn, setCheckIn] = useState(false);
  const plan = story.plan!;
  const sum = planSummary(plan, today);
  const { week } = sum;
  const ms = missionsThisWeek(state.routines, state.missions, plan.routineIds, week.from, week.to);
  const unit = plan.unit;
  const weekValue = week.need > 0 ? week.done / week.need : 1;
  // New plan stories start compact (collapsed); tap the header for the full status.
  const expanded = !story.collapsed;
  const color = HUD[story.stat];
  const verb = plan.mode === 'total' ? 'saved' : plan.target < plan.start ? 'lost' : 'gained';

  const header = (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={`${expanded ? 'Show less of' : 'Show full status of'} ${story.title}`}
      accessibilityState={{ expanded }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <StatIcon stat={story.stat} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ITEM_TITLE}>{story.title.toUpperCase()}</Text>
        <T muted variant="caption">
          {expanded
            ? `Ends ${longDate(plan.endsOn)} · week ${sum.weekIndex + 1} of ${sum.weeks}`
            : `This week ${fmtAmount(Math.max(0, week.done), unit)} / ${fmtAmount(week.need, unit)} · ${daysLeftLabel(sum.daysLeft)}`}
        </T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Pill status={sum.status} />
        <Text style={{ color: HUD.muted, fontSize: TYPE.label.fontSize }}>{expanded ? '▾' : '▸'}</Text>
      </View>
    </Pressable>
  );

  if (!expanded) {
    return (
      <View style={[ENTRY_CARD, { gap: 8 }]}>
        {header}
        <MarkedBar value={weekValue} marker={sum.expectedInWeek} color={color} height={6} />
      </View>
    );
  }

  return (
    <View style={[ENTRY_CARD, { gap: 12 }]}>
      {header}
      <View style={{ flexDirection: 'row', gap: 18 }}>{actions}</View>

      {/* Timeline: one segment per week; past weeks orange when short, stat colour when met. */}
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: sum.weeks }, (_, i) => {
            const past = sum.past[i];
            const v = past ? (past.need > 0 ? past.done / past.need : 1) : i === sum.weekIndex ? weekValue : 0;
            const c = past && past.done < past.need - 1e-6 ? HUD.xp : color;
            return (
              <View key={i} style={{ flex: 1 }}>
                <Bar value={past ? 1 : v} color={past ? c : color} height={6} />
              </View>
            );
          })}
        </View>
        <T muted variant="caption">
          {sum.past.length
            ? `Wk ${sum.past.length} ${fmtAmount(Math.max(0, sum.past.at(-1)!.done), unit)} of ${fmtAmount(sum.past.at(-1)!.need, unit)} · `
            : ''}
          {fmtAmount(plan.start, unit)} → {fmtAmount(sum.current, unit)} → {fmtAmount(plan.target, unit)}
        </T>
      </View>

      <View style={{ backgroundColor: HUD.panel, borderRadius: 8, padding: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T variant="micro" bold color={HUD.header}>
            RESULT THIS WEEK
          </T>
          <T variant="caption" muted>
            {shortDate(week.from)} – {shortDate(week.to)}
          </T>
        </View>
        <Text style={{ color: HUD.text, ...TYPE.label }}>
          <Text style={{ fontFamily: HEADER_FONT, fontSize: 24 }}>{fmtAmount(Math.max(0, week.done), unit)}</Text>
          <Text style={{ color: HUD.muted }}>
            {' '}
            / {fmtAmount(week.need, unit)} {verb}
          </Text>
        </Text>
        <MarkedBar value={weekValue} marker={sum.expectedInWeek} color={color} />
        <T muted variant="caption">
          {week.done >= week.need
            ? 'Week done. Anything extra makes next week lighter.'
            : `${fmtAmount(week.need - Math.max(0, week.done), unit)} to go · ${Math.max(0, daysBetween(today, week.to) + 1)} days left this week`}
        </T>
        {ms.of ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
              <T variant="micro" bold muted>
                MISSIONS DONE
              </T>
              <T variant="caption">
                {ms.done} <Text style={{ color: HUD.muted }}>/ {ms.of}</Text>
              </T>
            </View>
            <Bar value={ms.done / ms.of} color={HUD.pink} height={12} />
          </>
        ) : null}
      </View>

      {sum.repace ? (
        <View style={{ borderWidth: 1, borderColor: HUD.xp, backgroundColor: 'rgba(255,138,61,0.08)', borderRadius: 8, padding: 12, gap: 10 }}>
          <Text style={{ color: HUD.text, ...TYPE.caption }}>
            <Text style={{ color: HUD.xp, fontWeight: '700' }}>Short {fmtAmount(sum.repace.short, unit)} last week.</Text> To still finish by{' '}
            {shortDate(plan.endsOn)} you need <Text style={{ fontWeight: '700' }}>{fmtAmount(sum.repace.now, unit)} this week</Text> (was{' '}
            {fmtAmount(sum.repace.was, unit)}). Or add a week and end on {shortDate(addDays(plan.endsOn, 7))}.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button small label="Keep the date" color={HUD.action} onPress={() => dispatch({ type: 'answerRepace', storyId: story.id, week: sum.weekIndex })} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                small
                label="Add a week"
                color={HUD.muted}
                onPress={() => dispatch({ type: 'answerRepace', storyId: story.id, week: sum.weekIndex, extendDays: 7 })}
              />
            </View>
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <T muted variant="caption">
            {plan.log.length ? `Last check-in: ${plan.log.at(-1)!.date === today ? 'today' : shortDate(plan.log.at(-1)!.date)}` : 'No check-ins yet'}
          </T>
        </View>
        <Button small label={plan.mode === 'total' ? 'Add deposit' : 'Log check-in'} color={HUD.action} onPress={() => setCheckIn(true)} />
      </View>

      {children}
      {checkIn ? <CheckInModal story={story} onClose={() => setCheckIn(false)} /> : null}
    </View>
  );
}

/** "STORY · SAVE $1,000" tag on a story's daily mission (Today's Missions). */
export function StoryTag({ story }: { story: Story }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: story.stat === 'money' ? HUD.money : HUD.pink, borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2, marginBottom: 2 }}>
      <Text numberOfLines={1} style={{ color: story.stat === 'money' ? HUD.bg : '#FFFFFF', ...TYPE.micro, fontWeight: '700', letterSpacing: 0.6 }}>
        STORY · {story.title.toUpperCase()}
      </Text>
    </View>
  );
}

