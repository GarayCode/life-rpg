import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useGame } from '@/data/store';
import { dailyBoard, optionalBoard, STORY_CHAPTER_XP, STORY_COMPLETE_BONUS_XP, type MissionTemplate } from '@/game/missions';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { StatIcon } from '@/hud/stat-icon';
import { Bar, Button, Field, Panel, Screen, T, styles } from '@/hud/ui';
import { formatTime, isPastEvent } from '@/integrations/google-calendar';
import { syncCalendar, useCalendar } from '@/integrations/use-calendar';
import { FocusStar, RoutinesPanel, sortTodos, TodoDetails, todoMeta } from '@/todo/components';
import { FormModal } from '@/todo/form-modal';
import { routineStreak } from '@/todo/recurrence';

const STAT_KEYS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

/** Accept and Done share one width so the column lines up. */
const ACTION_WIDTH = 84;

/** The current time, refreshed every 30 seconds so buttons flip when an appointment ends. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function MissionRow({ m, optional, removable }: { m: MissionTemplate; optional?: boolean; removable?: boolean }) {
  const { state, today, dispatch } = useGame();
  const [open, setOpen] = useState(false);
  const taken = state.missions.find((x) => x.id === m.id && x.acceptedOn === today);
  const routine = taken?.recurId ? state.routines.find((r) => r.id === taken.recurId) : undefined;
  const meta = taken ? todoMeta(taken, routine ? routineStreak(routine, state.missions, today).current : undefined) : '';
  const editable = taken?.status === 'active';
  const now = useNow();
  // A calendar appointment whose time is up asks Done? in red: confirm it, or Remove it.
  const overdue = !!m.startsAt && taken?.status !== 'completed' && isPastEvent(m, now);
  const confirmDone = () => {
    if (!taken?.started) dispatch({ type: 'startMission', date: today, mission: m, optional });
    dispatch({ type: 'completeMission', date: today, id: m.id });
  };
  return (
    <View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <StatIcon stat={m.stat} />
      <Pressable style={{ flex: 1 }} disabled={!editable} onPress={() => setOpen((o) => !o)} accessibilityHint="Show priority, time, reminder and checklist">
        <T bold>{m.title}</T>
        <T muted size={12}>
          {m.startsAt ? `${formatTime(m.startsAt)} · Calendar · ` : ''}
          {STAT_LABELS[m.stat]} · {m.xp} XP
          {m.location ? ` · ${m.location}` : ''}
        </T>
      </Pressable>
      {taken ? <FocusStar m={taken} /> : null}
      {removable && taken?.status !== 'completed' ? (
        <Button small label="Remove" color={HUD.muted} onPress={() => dispatch({ type: 'dismissHustle', date: today, id: m.id })} />
      ) : null}
      {overdue ? (
        <Button small width={ACTION_WIDTH} color={HUD.overdue} filled label="Done?" onPress={confirmDone} />
      ) : !taken || (taken.status === 'active' && !taken.started) ? (
        <Button small width={ACTION_WIDTH} label="Start" color={HUD.action} onPress={() => dispatch({ type: 'startMission', date: today, mission: m, optional })} />
      ) : taken.status === 'active' ? (
        <Button small width={ACTION_WIDTH} color={HUD.pink} filled label="Done" onPress={() => dispatch({ type: 'completeMission', date: today, id: m.id })} />
      ) : (
        <View style={{ width: ACTION_WIDTH, alignItems: 'center' }}>
          <T color={HUD.success} bold>
            Complete
          </T>
        </View>
      )}
    </View>
    {meta || editable ? (
      <Pressable disabled={!editable} onPress={() => setOpen((o) => !o)} style={{ paddingLeft: 42, marginTop: -4, paddingBottom: 4 }}>
        <T size={12} color={HUD.header}>
          {meta}
          {editable ? `${meta ? ' · ' : ''}${open ? 'Hide details ▴' : 'Details ▾'}` : ''}
        </T>
      </Pressable>
    ) : null}
    {open && editable && taken ? <TodoDetails m={taken} /> : null}
    </View>
  );
}

function CalendarHustles() {
  const { state, today, dispatch } = useGame();
  const cal = useCalendar();
  const appointments = state.missions
    .filter((m) => m.id.startsWith('cal:') && m.acceptedOn === today)
    .sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
  if (!cal.supported) return null;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ gap: 4, marginBottom: 12 }}>
      {!cal.configured ? (
        <T muted size={12}>Add your Google client ID to import today's appointments (see Account).</T>
      ) : cal.connected ? (
        <T muted size={12}>
          {cal.syncing
            ? 'Syncing Google Calendar…'
            : cal.lastSync
              ? `Google Calendar synced automatically · ${appointments.length} appointment${appointments.length === 1 ? '' : 's'} today · ${formatTime(cal.lastSync)}`
              : 'Google Calendar connected · syncs automatically'}
        </T>
      ) : (
        <View style={styles.row}>
          <Pressable accessibilityRole="link" onPress={() => syncCalendar(dispatch, true)}>
            {({ hovered }: { hovered?: boolean }) => (
              <Text style={{ color: HUD.reputation, fontSize: 13, fontWeight: '700', textDecorationLine: hovered ? 'underline' : 'none' }}>
                {cal.syncing ? 'Connecting…' : 'Connect Calendar'}
              </Text>
            )}
          </Pressable>
          <T muted size={12}>One time only. After that, appointments import on their own.</T>
        </View>
      )}
      {cal.error ? (
        <T size={12} color={HUD.heat}>
          {cal.error}
        </T>
      ) : null}
      </View>
      {appointments.map((m) => (
        <MissionRow key={m.id} m={m} removable />
      ))}
    </View>
  );
}

function NewStoryForm({ onDone }: { onDone: () => void }) {
  const { today, dispatch } = useGame();
  const [title, setTitle] = useState('');
  const [stat, setStat] = useState<StatKey>('money');
  const [chapters, setChapters] = useState(['', '', '']);
  const save = () => {
    dispatch({ type: 'addStory', date: today, title, stat, chapters });
    onDone();
  };
  return (
    <View style={{ gap: 10 }}>
      <Field label="Goal" placeholder="Get out of credit card debt" value={title} onChangeText={setTitle} />
      <View style={styles.row}>
        {STAT_KEYS.map((k) => (
          <Button key={k} small label={STAT_LABELS[k]} color={stat === k ? HUD[k] : HUD.muted} onPress={() => setStat(k)} />
        ))}
      </View>
      {chapters.map((c, i) => (
        <Field
          key={i}
          label={`Chapter ${i + 1}`}
          placeholder={i === 0 ? 'List every card and balance' : ''}
          value={c}
          onChangeText={(v) => setChapters((cs) => cs.map((x, j) => (j === i ? v : x)))}
        />
      ))}
      <View style={styles.row}>
        <Button small label="+ Chapter" color={HUD.muted} onPress={() => setChapters((cs) => [...cs, ''])} />
        <Button small label="Start mission" color={HUD[stat]} onPress={save} />
        <Button small label="Cancel" color={HUD.muted} onPress={onDone} />
      </View>
    </View>
  );
}

const HUSTLE_SIZES = [
  { label: 'Quick', xp: 25 },
  { label: 'Solid', xp: 40 },
  { label: 'Big', xp: 60 },
];

/** Your own one-off hustle for today. It counts like any accepted hustle: finish it or remove it. */
function AddHustle() {
  const { today, dispatch } = useGame();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [stat, setStat] = useState<StatKey>('health');
  const [xp, setXp] = useState(40);
  const [location, setLocation] = useState('');
  if (!open) return <Button label="+ Add Hustle" color={HUD.pink} filled width="50%" onPress={() => setOpen(true)} />;
  const add = () => {
    const name = title.trim();
    if (name) {
      const id = `custom:${Date.now().toString(36)}`;
      const place = location.trim();
      dispatch({ type: 'acceptMission', date: today, mission: { id, stat, tier: 'hustle', title: name, xp, ...(place ? { location: place } : {}) } });
    }
    setTitle('');
    setLocation('');
    setOpen(false);
  };
  return (
    <>
    <Button label="+ Add Hustle" color={HUD.pink} filled width="50%" onPress={() => setOpen(true)} />
    <FormModal title="New hustle" onClose={() => setOpen(false)}>
    <View style={{ gap: 10 }}>
      <Field label="Hustle" placeholder="Meal prep for the week" value={title} onChangeText={setTitle} />
      <Field label="Address or place (optional, shows on Map)" placeholder="123 Main St, Chicago" value={location} onChangeText={setLocation} />
      <View style={styles.row}>
        {STAT_KEYS.map((k) => (
          <Button key={k} small label={STAT_LABELS[k]} color={stat === k ? HUD[k] : HUD.muted} onPress={() => setStat(k)} />
        ))}
      </View>
      <View style={styles.row}>
        {HUSTLE_SIZES.map((s) => (
          <Button key={s.xp} small label={`${s.label} · ${s.xp} XP`} color={xp === s.xp ? HUD.xp : HUD.muted} onPress={() => setXp(s.xp)} />
        ))}
      </View>
      <View style={styles.row}>
        <Button small label="Add hustle" color={HUD.pink} onPress={add} />
        <Button small label="Cancel" color={HUD.muted} onPress={() => setOpen(false)} />
      </View>
    </View>
    </FormModal>
    </>
  );
}

function MyStory() {
  const { state, today, dispatch } = useGame();
  const [adding, setAdding] = useState(false);
  const active = state.stories.filter((s) => !s.completedOn);
  const done = state.stories.filter((s) => s.completedOn);
  return (
    <Panel title="My story">
      <T muted size={13}>
        Your own long-term goals, split into chapters. {STORY_CHAPTER_XP} XP per chapter, {STORY_COMPLETE_BONUS_XP} XP bonus for finishing.
      </T>
      {active.map((s) => {
        const finished = s.chapters.filter((c) => c.doneOn).length;
        const next = s.chapters.find((c) => !c.doneOn);
        return (
          <View key={s.id} style={{ gap: 6, paddingVertical: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <StatIcon stat={s.stat} />
              <View style={{ flex: 1 }}>
                <T bold>{s.title}</T>
              </View>
              <T muted size={12}>
                {finished}/{s.chapters.length}
              </T>
            </View>
            <Bar value={finished / s.chapters.length} color={HUD[s.stat]} height={6} />
            {s.chapters.map((c, i) => (
              <Pressable
                key={c.id}
                disabled={!!c.doneOn || c !== next}
                onPress={() => dispatch({ type: 'completeChapter', date: today, storyId: s.id, chapterId: c.id })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!c.doneOn, disabled: c !== next }}
                style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingLeft: 4 }}>
                <T color={c.doneOn ? HUD[s.stat] : HUD.muted}>{c.doneOn ? '■' : '□'}</T>
                <T size={14} muted={!!c.doneOn || c !== next}>
                  Ch. {i + 1}: {c.title}
                  {c === next ? '  · tap when done' : ''}
                </T>
              </Pressable>
            ))}
          </View>
        );
      })}
      {done.map((s) => (
        <T key={s.id} size={13} color={HUD[s.stat]}>
          ★ {s.title} · finished {s.completedOn}
        </T>
      ))}
      <Button label="+ Add Mission" color={HUD.pink} filled width="50%" onPress={() => setAdding(true)} />
      {adding ? (
        <FormModal title="New story" onClose={() => setAdding(false)}>
          <NewStoryForm onDone={() => setAdding(false)} />
        </FormModal>
      ) : null}
    </Panel>
  );
}

export default function MissionsScreen() {
  const { state, stats, today } = useGame();
  const scores = {
    health: stats.health.score,
    money: stats.money.score,
    skills: stats.skills.score,
    reputation: stats.reputation.score,
  };
  const board = dailyBoard(today, scores);
  const optional = optionalBoard(today, scores);
  const history = state.missions.filter((m) => m.acceptedOn < today).slice(-10).reverse();
  const custom = sortTodos(state.missions.filter((m) => (m.id.startsWith('custom:') || m.recurId) && m.acceptedOn === today));

  return (
    <Screen>
      <Panel title="Today's hustles">
        <Text style={{ color: HUD.muted, fontSize: 13, fontWeight: '500' }}>
          Your appointments, plus picks for your weakest stat.{' '}
          <Text style={{ color: HUD.pink, fontWeight: '700' }}>Finish them before your set bedtime.</Text>
        </Text>
        <CalendarHustles />
        {board
          .filter((m) => !state.dismissed.includes(`${m.id}@${today}`))
          .map((m) => (
            <MissionRow key={m.id} m={m} removable />
          ))}
        {custom.map((m) => (
          <MissionRow key={m.id} m={m} removable />
        ))}
        <AddHustle />
      </Panel>

      <RoutinesPanel />

      <MyStory />

      <Panel title="Side jobs">
        <T muted size={13}>Side jobs for extra XP. Skipping them never costs you Reputation.</T>
        {optional.map((m) => (
          <MissionRow key={m.id} m={m} optional />
        ))}
      </Panel>

      <Panel title="History">
        {history.length === 0 ? <T muted size={13}>Nothing yet.</T> : null}
        {history.map((m) => (
          <View key={`${m.id}@${m.acceptedOn}`} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={13}>
              {m.acceptedOn} · {m.title}
              {m.optional ? ' (optional)' : ''}
              {m.carried ? ` (carried ×${m.carried})` : ''}
            </T>
            <T size={13} color={m.status === 'completed' ? HUD.success : m.status === 'failed' ? HUD.heat : HUD.muted}>
              {m.status}
            </T>
          </View>
        ))}
      </Panel>
    </Screen>
  );
}
