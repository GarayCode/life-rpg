import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useGame } from '@/data/store';
import { MAX_FOCUS, type Mission, type Priority, type Recurrence } from '@/game/missions';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { StatIcon } from '@/hud/stat-icon';
import { Button, Field, Panel, T, styles } from '@/hud/ui';

import { formatDay, formatHM, parseQuickAdd } from './quick-add';
import { FormModal } from './form-modal';
import { describeRule, routineStreak, streakBonus, WEEKDAY_SHORT } from './recurrence';
import { speechSupported, startDictation } from './speech';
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

/** White microphone silhouette, drawn with plain views so it needs no icon font. */
function MicIcon({ color = '#FFFFFF' }: { color?: string }) {
  return (
    <View style={{ width: 16, height: 20, alignItems: 'center' }}>
      <View style={{ width: 8, height: 12, borderRadius: 4, backgroundColor: color }} />
      <View
        style={{
          position: 'absolute',
          top: 6,
          width: 14,
          height: 9,
          borderWidth: 2,
          borderTopWidth: 0,
          borderColor: color,
          borderBottomLeftRadius: 7,
          borderBottomRightRadius: 7,
        }}
      />
      <View style={{ width: 2, height: 3, marginTop: 3, backgroundColor: color }} />
      <View style={{ width: 8, height: 2, borderRadius: 1, backgroundColor: color }} />
    </View>
  );
}

/** Solid pink mic button; shows a white stop square while listening. */
function MicButton({ listening, onPress }: { listening: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={listening ? 'Stop voice input' : 'Voice input'}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles.buttonSmall,
        { borderColor: HUD.pink, backgroundColor: HUD.pink, opacity: pressed ? 0.6 : 1, justifyContent: 'center', minWidth: 48 },
      ]}>
      {listening ? <View style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: '#FFFFFF' }} /> : <MicIcon />}
    </Pressable>
  );
}

const TIPS: { label: string; items: string[] }[] = [
  { label: 'Days', items: ['today, tomorrow, tonight', 'friday, next mon', 'in 3 days, 12/20'] },
  { label: 'Times', items: ['6am, 6:30pm, 18:00', 'at 7, noon, tonight'] },
  { label: 'Priority', items: ['!high  !med  !low', 'or p1  p2  p3, or say "high priority"'] },
  { label: 'Repeats', items: ['daily, every weekday', 'every mon and wed, every 3 days', 'weekly'] },
  { label: 'Reminders', items: ['remind 30m, remind 1h', '15 min before by default when there is a time', 'no reminder'] },
  { label: 'Stat', items: ['#health  #money  #skills  #rep', 'or guessed from words like gym, pay, study, call'] },
  { label: 'Checklist', items: ['anything after ": " split by commas', 'groceries tonight: milk, eggs'] },
  { label: 'Voice', items: ['tap the mic and say it', '"call mom Friday at six o\'clock, remind me 30 minutes before"'] },
];

/** The "What can I type?" cheat sheet: one block per kind of thing, examples on their own lines. */
function QuickAddTips() {
  return (
    <View style={{ gap: 14, paddingTop: 4 }}>
      {TIPS.map((t) => (
        <View key={t.label} style={{ gap: 3 }}>
          <T size={13} bold color={HUD.header}>
            {t.label}
          </T>
          {t.items.map((i) => (
            <T key={i} size={13} muted>
              {i}
            </T>
          ))}
        </View>
      ))}
    </View>
  );
}

/** "gym tomorrow 6am !high" → a mission. Repeats become routines. */
export function QuickAddPanel() {
  const { today, dispatch } = useGame();
  const [text, setText] = useState('');
  const [help, setHelp] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const [canSpeak, setCanSpeak] = useState(false);
  useEffect(() => {
    setCanSpeak(speechSupported());
    return () => stopRef.current?.();
  }, []);
  const toggleMic = () => {
    if (listening) return stopRef.current?.();
    setVoiceError(null);
    setListening(true);
    stopRef.current = startDictation({
      onText: (t) => setText(t),
      onEnd: () => {
        setListening(false);
        stopRef.current = null;
      },
      onError: setVoiceError,
    });
  };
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
    <Panel title="Quick add or task">
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <Field label="Type it like you'd say it" placeholder="gym tomorrow 6am !high" value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" />
        {canSpeak ? <MicButton listening={listening} onPress={toggleMic} /> : null}
        <Button small label="Add" color={HUD.pink} filled onPress={add} />
      </View>
      {listening ? (
        <T size={12} color={HUD.health}>
          Listening… say it like "gym tomorrow at 6 a.m., high priority".
        </T>
      ) : null}
      {voiceError ? (
        <T size={12} color={HUD.heat}>
          {voiceError}
        </T>
      ) : null}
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
      <TextLink label={help ? 'What can I type? ▴' : 'What can I type? ▾'} onPress={() => setHelp((h) => !h)} />
      {help ? <QuickAddTips /> : null}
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
        <Button small label="Add routine" color={HUD.pink} filled onPress={save} />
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
      <Button label="+ Add Routine" color={HUD.pink} filled width="50%" onPress={() => setAdding(true)} />
      {adding ? (
        <FormModal title="New routine" onClose={() => setAdding(false)}>
          <NewRoutineForm onDone={() => setAdding(false)} />
        </FormModal>
      ) : null}
    </Panel>
  );
}

/** Profile setting: whether your own unfinished to-dos roll over to the next day. */
export function AutoCarryPanel() {
  const { state, dispatch } = useGame();
  return (
    <Panel title="Unfinished missions">
      <T muted size={13}>
        {state.autoCarry
          ? 'Auto-carry is on: missions you added yourself that you don\'t finish move to the next day.'
          : 'Auto-carry is off: missions you added yourself fail at midnight if unfinished.'}
      </T>
      <TextLink label={state.autoCarry ? 'Turn off auto-carry' : 'Turn on auto-carry'} onPress={() => dispatch({ type: 'setAutoCarry', on: !state.autoCarry })} />
    </Panel>
  );
}
