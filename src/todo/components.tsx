import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useGame } from '@/data/store';
import { MAX_FOCUS, type Mission, type Priority, type Recurrence } from '@/game/missions';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { StatIcon } from '@/hud/stat-icon';
import { Button, Field, Panel, T, styles } from '@/hud/ui';

import { formatDay, formatHM, parseQuickAdd } from './quick-add';
import { describeRule, routineStreak, streakBonus, WEEKDAY_SHORT } from './recurrence';
import { reminderPermission, requestReminderPermission, type ReminderPermission } from './reminders';

const STAT_KEYS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

export const PRIORITY_LABEL: Record<Priority, string> = { high: 'High', med: 'Medium', low: 'Low' };
export const PRIORITY_COLOR: Record<Priority, string> = { high: HUD.health, med: HUD.xp, low: HUD.skills };
const PRIORITY_RANK: Record<Priority, number> = { high: 0, med: 1, low: 2 };

/** Focus picks first, then priority, then due time, then the order they were added. */
export function sortTodos(ms: Mission[]): Mission[] {
  return [...ms].sort(
    (a, b) =>
      Number(!!b.focus) - Number(!!a.focus) ||
      (a.priority ? PRIORITY_RANK[a.priority] : 3) - (b.priority ? PRIORITY_RANK[b.priority] : 3) ||
      (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'),
  );
}

const REMIND_OPTIONS = [
  { label: 'Off', min: -1 },
  { label: 'At time', min: 0 },
  { label: '15m before', min: 15 },
  { label: '1h before', min: 60 },
];

function Chip({ label, on, color, onPress }: { label: string; on: boolean; color: string; onPress: () => void }) {
  return <Button small label={label} color={on ? color : HUD.muted} onPress={onPress} />;
}

function TextLink({ label, color = HUD.reputation, onPress }: { label: string; color?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress}>
      {({ hovered }: { hovered?: boolean; pressed: boolean }) => (
        <Text style={{ color, fontSize: 13, fontWeight: '700', textDecorationLine: hovered ? 'underline' : 'none' }}>{label}</Text>
      )}
    </Pressable>
  );
}

/** Asks for notification permission from a tap (browsers require one), and says when reminders are blocked. */
export function ReminderPermissionHint() {
  const [perm, setPerm] = useState<ReminderPermission | null>(null);
  useEffect(() => {
    reminderPermission().then(setPerm, () => setPerm('unsupported'));
  }, []);
  if (perm === 'default')
    return <TextLink label="Turn on reminder notifications" onPress={() => requestReminderPermission().then(setPerm, () => {})} />;
  if (perm === 'denied')
    return (
      <T muted size={12}>
        Notifications are blocked, so reminders won't pop up. Allow them in your settings.
      </T>
    );
  return null;
}

/** One-line summary under a mission title: time, priority, routine streak, carried, checklist. */
export function todoMeta(m: Mission, streak?: number): string {
  const bits: string[] = [];
  if (m.dueTime) bits.push(`${formatHM(m.dueTime)}${(m.remindBefore ?? -1) >= 0 ? ' 🔔' : ''}`);
  if (m.priority) bits.push(`${PRIORITY_LABEL[m.priority]} priority`);
  if (m.recurId && streak) bits.push(`🔥 ${streak}`);
  if (m.carried) bits.push(`Carried over${m.carried > 1 ? ` ×${m.carried}` : ''}`);
  if (m.subtasks?.length) bits.push(`☑ ${m.subtasks.filter((s) => s.done).length}/${m.subtasks.length}`);
  return bits.join(' · ');
}

/** Priority, due time, reminder and checklist for an accepted mission. */
export function TodoDetails({ m }: { m: Mission }) {
  const { dispatch } = useGame();
  const date = m.acceptedOn;
  const [time, setTime] = useState(m.dueTime ? formatHM(m.dueTime) : '');
  const [sub, setSub] = useState('');
  const saveTime = () => {
    const raw = time.trim();
    if (!raw) return dispatch({ type: 'updateMission', date, id: m.id, patch: { dueTime: undefined, remindBefore: undefined } });
    const parsed = parseQuickAdd(`x ${/^\d{1,2}$/.test(raw) ? `at ${raw}` : raw}`, date);
    if (parsed?.dueTime) {
      dispatch({ type: 'updateMission', date, id: m.id, patch: { dueTime: parsed.dueTime, remindBefore: m.remindBefore ?? 15 } });
      setTime(formatHM(parsed.dueTime));
    }
  };
  const addSub = () => {
    dispatch({ type: 'addSubtask', date, id: m.id, title: sub });
    setSub('');
  };
  return (
    <View style={{ gap: 8, paddingLeft: 34, paddingBottom: 8 }}>
      <View style={styles.row}>
        {(['high', 'med', 'low'] as Priority[]).map((p) => (
          <Chip
            key={p}
            label={PRIORITY_LABEL[p]}
            on={m.priority === p}
            color={PRIORITY_COLOR[p]}
            onPress={() => dispatch({ type: 'updateMission', date, id: m.id, patch: { priority: m.priority === p ? undefined : p } })}
          />
        ))}
      </View>
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <Field label="Due time" placeholder="6:30pm" value={time} onChangeText={setTime} onBlur={saveTime} onSubmitEditing={saveTime} />
        <Button small label="Set" color={HUD.action} onPress={saveTime} />
      </View>
      {m.dueTime ? (
        <View style={styles.row}>
          {REMIND_OPTIONS.map((o) => (
            <Chip
              key={o.min}
              label={o.label}
              on={(m.remindBefore ?? -1) === o.min || (o.min === -1 && (m.remindBefore ?? -1) < 0)}
              color={HUD.header}
              onPress={() => dispatch({ type: 'updateMission', date, id: m.id, patch: { remindBefore: o.min } })}
            />
          ))}
        </View>
      ) : null}
      {m.dueTime && (m.remindBefore ?? -1) >= 0 ? <ReminderPermissionHint /> : null}
      {(m.subtasks ?? []).map((s) => (
        <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!s.done }}
            onPress={() => dispatch({ type: 'toggleSubtask', date, id: m.id, subtaskId: s.id })}
            style={{ flexDirection: 'row', gap: 8, flex: 1, alignItems: 'center' }}>
            <T color={s.done ? HUD.success : HUD.muted}>{s.done ? '■' : '□'}</T>
            <T size={14} muted={!!s.done}>
              {s.title}
            </T>
          </Pressable>
          <TextLink label="✕" color={HUD.muted} onPress={() => dispatch({ type: 'removeSubtask', date, id: m.id, subtaskId: s.id })} />
        </View>
      ))}
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <Field label="Checklist item" placeholder="Pack gym bag" value={sub} onChangeText={setSub} onSubmitEditing={addSub} />
        <Button small label="+ Add" color={HUD.action} onPress={addSub} />
      </View>
    </View>
  );
}

/** Star toggle for the Top 3. */
export function FocusStar({ m }: { m: Mission }) {
  const { state, dispatch } = useGame();
  const full = state.missions.filter((x) => x.acceptedOn === m.acceptedOn && x.focus && x.status === 'active').length >= MAX_FOCUS;
  if (m.status !== 'active') return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={m.focus ? 'Remove from Top 3' : 'Add to Top 3'}
      disabled={!m.focus && full}
      onPress={() => dispatch({ type: 'toggleFocus', date: m.acceptedOn, id: m.id })}
      hitSlop={8}>
      <Text style={{ fontSize: 20, color: m.focus ? HUD.header : full ? HUD.panelEdge : HUD.muted }}>{m.focus ? '★' : '☆'}</Text>
    </Pressable>
  );
}

/** "gym tomorrow 6am !high" → a mission. Repeats become routines. */
export function QuickAddPanel() {
  const { today, dispatch } = useGame();
  const [text, setText] = useState('');
  const [help, setHelp] = useState(false);
  const parsed = parseQuickAdd(text, today);
  const add = () => {
    if (!parsed) return;
    const extras = {
      ...(parsed.priority ? { priority: parsed.priority } : {}),
      ...(parsed.dueTime ? { dueTime: parsed.dueTime } : {}),
      ...(parsed.remindBefore !== undefined ? { remindBefore: parsed.remindBefore } : {}),
    };
    if (parsed.recurrence) {
      dispatch({
        type: 'addRoutine',
        date: today,
        routine: { title: parsed.title, stat: parsed.stat, xp: parsed.xp, rule: parsed.recurrence, startsOn: parsed.on, ...extras, ...(parsed.subtasks.length ? { subtasks: parsed.subtasks } : {}) },
      });
    } else {
      dispatch({
        type: 'addTodo',
        date: today,
        on: parsed.on,
        mission: {
          id: `custom:${Date.now().toString(36)}`,
          stat: parsed.stat,
          tier: 'hustle',
          title: parsed.title,
          xp: parsed.xp,
          ...extras,
          ...(parsed.subtasks.length ? { subtasks: parsed.subtasks.map((t, i) => ({ id: `${i + 1}`, title: t })) } : {}),
        },
      });
    }
    setText('');
  };
  return (
    <Panel title="Quick add">
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <Field label="Type it like you'd say it" placeholder="gym tomorrow 6am !high" value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" />
        <Button small label="Add" color={HUD.pink} filled onPress={add} />
      </View>
      {parsed ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <StatIcon stat={parsed.stat} />
          <T muted size={12}>
            {[
              parsed.title,
              parsed.recurrence ? `${describeRule(parsed.recurrence)}${parsed.on !== today ? ` from ${formatDay(parsed.on, today)}` : ''}` : formatDay(parsed.on, today),
              parsed.dueTime ? formatHM(parsed.dueTime) : null,
              parsed.remindBefore !== undefined ? `🔔 ${parsed.remindBefore ? `${parsed.remindBefore}m before` : 'at time'}` : null,
              parsed.priority ? `${PRIORITY_LABEL[parsed.priority]} priority` : null,
              STAT_LABELS[parsed.stat],
              `${parsed.xp} XP`,
              parsed.subtasks.length ? `☑ ${parsed.subtasks.length}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </T>
        </View>
      ) : null}
      {help ? (
        <T muted size={12}>
          Days: today, tomorrow, friday, next mon, in 3 days, 12/20.{'\n'}Times: 6am, 6:30pm, 18:00, at 7, noon, tonight.{'\n'}Priority: !high
          !med !low (or p1 p2 p3).{'\n'}Repeats: daily, every weekday, every mon and wed, every 3 days, weekly.{'\n'}Reminders: remind 30m
          (15m by default when there's a time), no reminder.{'\n'}Stat: #health #money #skills #rep, or guessed from words like gym, pay, study,
          call.{'\n'}Checklist: anything after ": " split by commas, e.g. groceries tonight: milk, eggs.
        </T>
      ) : (
        <TextLink label="What can I type?" onPress={() => setHelp(true)} />
      )}
    </Panel>
  );
}

/** Today's Top 3: the missions you starred. */
export function FocusPanel({ renderRow }: { renderRow: (m: Mission) => React.ReactNode }) {
  const { state, today } = useGame();
  const picks = sortTodos(state.missions.filter((m) => m.acceptedOn === today && m.focus));
  return (
    <Panel title="Top 3 today">
      {picks.length === 0 ? (
        <T muted size={13}>
          Tap ☆ on up to {MAX_FOCUS} missions to make them today's focus.
        </T>
      ) : (
        picks.map((m) => <View key={m.id}>{renderRow(m)}</View>)
      )}
    </Panel>
  );
}

const RULES: { label: string; rule: Recurrence }[] = [
  { label: 'Daily', rule: { kind: 'daily' } },
  { label: 'Weekdays', rule: { kind: 'weekdays' } },
  { label: 'Weekly', rule: { kind: 'weekly', days: [] } },
  { label: 'Every N days', rule: { kind: 'interval', every: 2 } },
];

function NewRoutineForm({ onDone }: { onDone: () => void }) {
  const { today, dispatch } = useGame();
  const [title, setTitle] = useState('');
  const [stat, setStat] = useState<StatKey>('health');
  const [rule, setRule] = useState<Recurrence>({ kind: 'daily' });
  const [every, setEvery] = useState('2');
  const [time, setTime] = useState('');
  const save = () => {
    const finalRule: Recurrence = rule.kind === 'interval' ? { kind: 'interval', every: Math.max(1, Number(every) || 1) } : rule;
    if (finalRule.kind === 'weekly' && !finalRule.days.length) return;
    const dueTime = time.trim() ? parseQuickAdd(`x ${/^\d{1,2}$/.test(time.trim()) ? `at ${time.trim()}` : time.trim()}`, today)?.dueTime : undefined;
    dispatch({
      type: 'addRoutine',
      date: today,
      routine: { title, stat, xp: 40, rule: finalRule, startsOn: today, ...(dueTime ? { dueTime, remindBefore: 15 } : {}) },
    });
    onDone();
  };
  return (
    <View style={{ gap: 10 }}>
      <Field label="Routine" placeholder="Walk 8,000 steps" value={title} onChangeText={setTitle} />
      <View style={styles.row}>
        {STAT_KEYS.map((k) => (
          <Chip key={k} label={STAT_LABELS[k]} on={stat === k} color={HUD[k]} onPress={() => setStat(k)} />
        ))}
      </View>
      <View style={styles.row}>
        {RULES.map((r) => (
          <Chip key={r.label} label={r.label} on={rule.kind === r.rule.kind} color={HUD.xp} onPress={() => setRule(r.rule)} />
        ))}
      </View>
      {rule.kind === 'weekly' ? (
        <View style={styles.row}>
          {WEEKDAY_SHORT.map((d, i) => (
            <Chip
              key={d}
              label={d}
              on={rule.days.includes(i)}
              color={HUD.xp}
              onPress={() => setRule({ kind: 'weekly', days: rule.days.includes(i) ? rule.days.filter((x) => x !== i) : [...rule.days, i] })}
            />
          ))}
        </View>
      ) : null}
      {rule.kind === 'interval' ? <Field label="Every how many days" keyboardType="number-pad" value={every} onChangeText={setEvery} /> : null}
      <Field label="Time (optional, reminds 15 min before)" placeholder="7am" value={time} onChangeText={setTime} />
      <View style={styles.row}>
        <Button small label="Add routine" color={HUD.pink} onPress={save} />
        <Button small label="Cancel" color={HUD.muted} onPress={onDone} />
      </View>
    </View>
  );
}

/** Recurring missions and their streaks. */
export function RoutinesPanel() {
  const { state, today, dispatch } = useGame();
  const [adding, setAdding] = useState(false);
  return (
    <Panel title="Routines">
      <T muted size={13}>
        Missions that come back on a schedule. Each day in a row adds +5 XP (up to +50). Missing a day ends the streak but never hurts
        Reputation.
      </T>
      {state.routines.map((r) => {
        const { current, best } = routineStreak(r, state.missions, today);
        return (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
            <StatIcon stat={r.stat} />
            <View style={{ flex: 1 }}>
              <T bold>{r.title}</T>
              <T muted size={12}>
                {describeRule(r.rule)}
                {r.dueTime ? ` · ${formatHM(r.dueTime)}` : ''} · 🔥 {current} (best {best}) · next +{streakBonus(current)} XP bonus
              </T>
            </View>
            <Button small label="Remove" color={HUD.muted} onPress={() => dispatch({ type: 'removeRoutine', date: today, id: r.id })} />
          </View>
        );
      })}
      {adding ? <NewRoutineForm onDone={() => setAdding(false)} /> : <Button label="+ Add Routine" color={HUD.pink} filled width="50%" onPress={() => setAdding(true)} />}
    </Panel>
  );
}

/** To-dos scheduled for later days. */
export function UpcomingPanel() {
  const { state, today, dispatch } = useGame();
  const upcoming = state.missions
    .filter((m) => m.acceptedOn > today && m.status === 'active')
    .sort((a, b) => a.acceptedOn.localeCompare(b.acceptedOn) || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'));
  return (
    <Panel title="Upcoming">
      {upcoming.length === 0 ? <T muted size={13}>Nothing scheduled. Try Quick add with a day, like "call mom friday".</T> : null}
      {upcoming.map((m) => (
        <View key={`${m.id}@${m.acceptedOn}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <StatIcon stat={m.stat} />
          <View style={{ flex: 1 }}>
            <T bold>{m.title}</T>
            <T muted size={12}>
              {[formatDay(m.acceptedOn, today), todoMeta(m), `${m.xp} XP`].filter(Boolean).join(' · ')}
            </T>
          </View>
          <Button small label="Remove" color={HUD.muted} onPress={() => dispatch({ type: 'removeTodo', on: m.acceptedOn, id: m.id })} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <T muted size={12}>
          Auto-carry is {state.autoCarry ? 'on: unfinished to-dos you added move to the next day.' : 'off: unfinished to-dos fail at midnight.'}
        </T>
        <TextLink label={state.autoCarry ? 'Turn off' : 'Turn on'} onPress={() => dispatch({ type: 'setAutoCarry', on: !state.autoCarry })} />
      </View>
    </Panel>
  );
}
