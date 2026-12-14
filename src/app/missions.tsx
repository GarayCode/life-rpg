import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { addDays, localToday } from '@/data/dates';
import { computeStats } from '@/data/stats';
import { withEdits, type HustleEdit } from '@/data/state';
import { useGame } from '@/data/store';
import { currentMotivation } from '@/game/motivation';
import { dailyBoard, HUSTLES, optionalBoard, STORY_CHAPTER_XP, STORY_COMPLETE_BONUS_XP, type MissionTemplate, type Story } from '@/game/missions';
import { HEADER_FONT, HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { ConfirmModal } from '@/hud/confirm-modal';
import { EditModal } from '@/hud/edit-modal';
import { StatIcon } from '@/hud/stat-icon';
import { Bar, Button, Field, Panel, Screen, T, styles } from '@/hud/ui';
import { TAP_TARGET, TYPE } from '@/hud/type';
import { formatTime, timeOnDate } from '@/integrations/google-calendar';
import { syncCalendar, updateCalendarMission, useCalendar } from '@/integrations/use-calendar';

const STAT_KEYS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

// eslint-disable-next-line @typescript-eslint/no-require-imports
const AVATAR = require('@/assets/images/avatar.jpg');
/** Player avatar beside TODAY'S MISSIONS: small square with a pink frame. */
const AVATAR_STYLE = { width: 58, height: 58, borderRadius: 4, borderWidth: 2, borderColor: HUD.pink } as const;

/** Extra space between a section's intro text and its first entry card (on top of the panel gap). */
const SECTION_INTRO_GAP = 22;

/** Done buttons share one width so the column lines up. */
const ACTION_WIDTH = 76;

/** Entry card under Today's Missions and My Story: dark box, thin pink top edge, lifted with a soft shadow. */
const ENTRY_CARD = {
  backgroundColor: HUD.bg,
  borderColor: HUD.panelEdge,
  borderWidth: 1,
  borderTopColor: HUD.pink,
  borderTopWidth: 3,
  borderRadius: 4,
  padding: 12,
  shadowColor: '#000',
  shadowOpacity: 0.55,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 6,
} as const;

/** Mission and story titles: caps in the header font. */
const ITEM_TITLE = { color: HUD.text, fontFamily: HEADER_FONT, fontSize: 21, lineHeight: 27, letterSpacing: 0.5 } as const;

function MissionRow({
  m,
  optional,
  removable,
  editable,
  calendar,
  card,
}: {
  m: MissionTemplate;
  optional?: boolean;
  removable?: boolean;
  editable?: boolean;
  /** Imported from Google Calendar: Edit writes back to the calendar. */
  calendar?: boolean;
  /** Show as a floating card (Today's Missions). */
  card?: boolean;
}) {
  const { state, today, dispatch } = useGame();
  const taken = state.missions.find((x) => x.id === m.id && x.acceptedOn === today);
  const [confirming, setConfirming] = useState(false);
  const [confirmingDone, setConfirmingDone] = useState(false);
  const [editing, setEditing] = useState(false);
  // Finished missions leave the list once confirmed (still saved for XP).
  if (taken?.status === 'completed') return null;
  const complete = () => {
    setConfirmingDone(false);
    if (!taken) dispatch({ type: 'acceptMission', date: today, mission: m, optional });
    dispatch({ type: 'completeMission', date: today, id: m.id });
  };
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }, card ? ENTRY_CARD : null]}>
      <StatIcon stat={m.stat} />
      <View style={{ flex: 1 }}>
        <Text style={ITEM_TITLE}>{m.title.toUpperCase()}</Text>
        <T muted variant="caption">
          {m.startsAt ? `${formatTime(m.startsAt)} · Calendar · ` : ''}
          {STAT_LABELS[m.stat]} · {m.xp} XP
          {m.location ? ` · ${m.location}` : ''}
        </T>
        {removable || editable || calendar ? (
          <View style={{ flexDirection: 'row', gap: 18 }}>
            {editable || calendar ? <TextAction label="Edit" a11y={`Edit ${m.title}`} onPress={() => setEditing(true)} /> : null}
            {removable ? <TextAction label="Remove" a11y={`Remove ${m.title}`} onPress={() => setConfirming(true)} /> : null}
          </View>
        ) : null}
        {calendar && editing ? <EditCalendarModal m={m} onClose={() => setEditing(false)} /> : null}
        {removable ? (
          <ConfirmModal
            visible={confirming}
            title="Remove?"
            message={`Are you sure you want to remove "${m.title}"?`}
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              // Your own side jobs are deleted for good; everything else is just hidden for today.
              if (m.id.startsWith('side:')) dispatch({ type: 'removeSideJob', id: m.id });
              else dispatch({ type: 'dismissHustle', date: today, id: m.id });
            }}
          />
        ) : null}
        {editable && editing ? (
          m.id.startsWith('custom:') ? (
            <EditCustomModal m={m} onClose={() => setEditing(false)} />
          ) : m.id.startsWith('side:') ? (
            <SideJobModal job={m} onClose={() => setEditing(false)} />
          ) : (
            <EditHustleModal m={m} optional={optional} onClose={() => setEditing(false)} />
          )
        ) : null}
      </View>
      <Button small width={ACTION_WIDTH} label="Done" color={HUD.action} onPress={() => setConfirmingDone(true)} />
      <ConfirmModal
        visible={confirmingDone}
        title={optional ? 'Sidejob complete?' : 'Mission complete?'}
        message={`Did you finish "${m.title.toUpperCase()}?"`}
        confirmLabel="Done"
        confirmColor={HUD.pink}
        onCancel={() => setConfirmingDone(false)}
        onConfirm={complete}
      />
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
    <View style={{ gap: 12 }}>
      <View style={{ gap: 4, marginBottom: SECTION_INTRO_GAP }}>
      {!cal.configured ? (
        <T muted variant="caption">Add your Google client ID to import today's appointments (see Account).</T>
      ) : cal.connected ? (
        <T muted variant="caption">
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
              <Text style={{ color: HUD.reputation, ...TYPE.label, fontWeight: '700', textDecorationLine: hovered ? 'underline' : 'none' }}>
                {cal.syncing ? 'Connecting…' : 'Connect Calendar'}
              </Text>
            )}
          </Pressable>
          <T muted variant="caption">One time only. After that, appointments import on their own.</T>
        </View>
      )}
      {cal.error ? (
        <T variant="caption" color={HUD.heat}>
          {cal.error}
        </T>
      ) : null}
      </View>
      {appointments.map((m) => (
        <MissionRow key={m.id} m={m} removable calendar card />
      ))}
    </View>
  );
}

/** Small dimmed text button under a row (Edit, Remove). */
function TextAction({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} hitSlop={8} style={{ alignSelf: 'flex-start', paddingTop: 2 }}>
      <T muted variant="caption">
        {label}
      </T>
    </Pressable>
  );
}

function StatPicker({ value, onChange }: { value: StatKey; onChange: (k: StatKey) => void }) {
  return (
    <View style={styles.row}>
      {STAT_KEYS.map((k) => (
        <Button key={k} small label={STAT_LABELS[k]} color={value === k ? HUD[k] : HUD.muted} onPress={() => onChange(k)} />
      ))}
    </View>
  );
}

/** Edit a Google Calendar appointment: title, start and end time (today), and place. Saves to Google Calendar. */
function EditCalendarModal({ m, onClose }: { m: MissionTemplate; onClose: () => void }) {
  const { today, dispatch } = useGame();
  const [title, setTitle] = useState(m.title);
  const startText = m.startsAt ? formatTime(m.startsAt) : '';
  const endText = m.endsAt ? formatTime(m.endsAt) : '';
  const [start, setStart] = useState(startText);
  const [end, setEnd] = useState(endText);
  const [location, setLocation] = useState(m.location ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Times stay on the event's start day; an end at or before the start means it runs past midnight.
  const startDay = m.startsAt ? localToday(new Date(m.startsAt)) : today;
  const startIso = timeOnDate(startDay, start);
  const endSameDay = timeOnDate(startDay, end);
  const endIso = endSameDay && startIso && endSameDay <= startIso ? timeOnDate(addDays(startDay, 1), end) : endSameDay;
  const timesOk = !!startIso && !!endIso && endIso > startIso;
  const valid = title.trim().length > 0 && timesOk && !saving;
  const save = async () => {
    if (!startIso || !endIso) return;
    setSaving(true);
    setError(null);
    try {
      // Only send times you changed, so a title or place edit never reshapes the event.
      const timesChanged = start !== startText || end !== endText;
      await updateCalendarMission(dispatch, m.id, { title, location, ...(timesChanged ? { start: startIso, end: endIso } : {}) });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };
  return (
    <EditModal visible title="Edit mission" onCancel={onClose} onSave={save} saveDisabled={!valid}>
      <T muted variant="caption">
        Changes save to your Google Calendar.
      </T>
      <Field label="Title" value={title} onChangeText={setTitle} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Starts" placeholder="9:30 AM" value={start} onChangeText={setStart} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Ends" placeholder="10:30 AM" value={end} onChangeText={setEnd} />
        </View>
      </View>
      {!timesOk && start && end ? (
        <T variant="caption" color={HUD.heat}>
          Use a time like 9:30 AM or 14:00.
        </T>
      ) : null}
      <Field label="Place" placeholder="123 Main St, Chicago" value={location} onChangeText={setLocation} />
      {saving ? (
        <T muted variant="caption">
          Saving to Google Calendar…
        </T>
      ) : null}
      {error ? (
        <T variant="caption" color={HUD.heat}>
          {error}
        </T>
      ) : null}
    </EditModal>
  );
}

/** Edit one of your own missions added with + Add Mission: name, stat, XP and place. */
function EditCustomModal({ m, onClose }: { m: MissionTemplate; onClose: () => void }) {
  const { today, dispatch } = useGame();
  const [title, setTitle] = useState(m.title);
  const [stat, setStat] = useState<StatKey>(m.stat);
  const [xp, setXp] = useState(String(m.xp));
  const [location, setLocation] = useState(m.location ?? '');
  const xpNum = Number(xp);
  const valid = title.trim().length > 0 && Number.isFinite(xpNum) && xpNum >= 5 && xpNum <= 200;
  const save = () => {
    dispatch({ type: 'editMission', date: today, id: m.id, title, stat, xp: xpNum, location });
    onClose();
  };
  return (
    <EditModal visible title="Edit mission" onCancel={onClose} onSave={save} saveDisabled={!valid}>
      <Field label="Name" value={title} onChangeText={setTitle} />
      <Field label="Address or place (optional, shows on Map)" value={location} onChangeText={setLocation} />
      <StatPicker value={stat} onChange={setStat} />
      <Field label="XP (5–200)" value={xp} onChangeText={(v) => setXp(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" />
    </EditModal>
  );
}

/** Create (no job) or edit one of your own side jobs: name, stat and XP. */
function SideJobModal({ job, onClose }: { job?: MissionTemplate; onClose: () => void }) {
  const { dispatch } = useGame();
  const [title, setTitle] = useState(job?.title ?? '');
  const [stat, setStat] = useState<StatKey>(job?.stat ?? 'skills');
  const [xp, setXp] = useState(String(job?.xp ?? 30));
  const xpNum = Number(xp);
  const valid = title.trim().length > 0 && Number.isFinite(xpNum) && xpNum >= 5 && xpNum <= 200;
  const save = () => {
    dispatch({ type: 'saveSideJob', id: job?.id, title, stat, xp: xpNum });
    onClose();
  };
  return (
    <EditModal visible title={job ? 'Edit sidejob' : 'New sidejob'} onCancel={onClose} onSave={save} saveDisabled={!valid}>
      <Field label="Name" placeholder="Read 10 pages" value={title} onChangeText={setTitle} />
      <StatPicker value={stat} onChange={setStat} />
      <Field label="XP (5–200)" value={xp} onChangeText={(v) => setXp(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" />
    </EditModal>
  );
}

function AddSideJob() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button label="+ Add Side Job" color={HUD.pink} filled width="50%" onPress={() => setOpen(true)} />
      {open ? <SideJobModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Edit a built-in side job / hustle: name, stat and XP. Saved as an override, so Restore brings back the original. */
function EditHustleModal({ m, optional, onClose }: { m: MissionTemplate; optional?: boolean; onClose: () => void }) {
  const { state, dispatch } = useGame();
  const [title, setTitle] = useState(m.title);
  const [stat, setStat] = useState<StatKey>(m.stat);
  const [xp, setXp] = useState(String(m.xp));
  const original = HUSTLES.find((h) => h.id === m.id);
  const edited = !!state.hustleEdits[m.id];
  const xpNum = Number(xp);
  const valid = title.trim().length > 0 && Number.isFinite(xpNum) && xpNum >= 5 && xpNum <= 200;
  const save = () => {
    const edit: HustleEdit = { title: title.trim(), stat, xp: xpNum };
    const same = original && edit.title === original.title && edit.stat === original.stat && edit.xp === original.xp;
    dispatch({ type: 'editHustle', id: m.id, edit: same ? null : edit });
    onClose();
  };
  return (
    <EditModal
      visible
      title={optional ? 'Edit sidejob' : 'Edit mission'}
      onCancel={onClose}
      onSave={save}
      saveDisabled={!valid}
      footer={
        edited ? (
          <TextAction
            label="Restore original"
            a11y="Restore the original"
            onPress={() => {
              dispatch({ type: 'editHustle', id: m.id, edit: null });
              onClose();
            }}
          />
        ) : null
      }>
      <Field label="Name" value={title} onChangeText={setTitle} />
      <StatPicker value={stat} onChange={setStat} />
      <Field label="XP (5–200)" value={xp} onChangeText={(v) => setXp(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" />
    </EditModal>
  );
}

/** Edit a story: goal, stat and chapters. Finished chapters can be renamed but not removed. */
function EditStoryModal({ story, onClose }: { story: Story; onClose: () => void }) {
  const { dispatch } = useGame();
  const [title, setTitle] = useState(story.title);
  const [stat, setStat] = useState<StatKey>(story.stat);
  const [chapters, setChapters] = useState<{ id?: string; title: string; done?: boolean }[]>(
    story.chapters.map((c) => ({ id: c.id, title: c.title, done: !!c.doneOn })),
  );
  const openLeft = chapters.some((c) => !c.done && c.title.trim());
  const valid = title.trim().length > 0 && openLeft;
  const save = () => {
    dispatch({ type: 'editStory', storyId: story.id, title, stat, chapters: chapters.map(({ id, title: t }) => ({ id, title: t })) });
    onClose();
  };
  return (
    <EditModal visible title="Edit mission" onCancel={onClose} onSave={save} saveDisabled={!valid}>
      <Field label="Goal" value={title} onChangeText={setTitle} />
      <StatPicker value={stat} onChange={setStat} />
      {chapters.map((c, i) => (
        <View key={c.id ?? `new-${i}`} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field
              label={`Chapter ${i + 1}${c.done ? ' · done' : ''}`}
              value={c.title}
              onChangeText={(v) => setChapters((cs) => cs.map((x, j) => (j === i ? { ...x, title: v } : x)))}
            />
          </View>
          {!c.done ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete chapter ${i + 1}`}
              onPress={() => setChapters((cs) => cs.filter((_, j) => j !== i))}
              hitSlop={8}
              style={{ minHeight: TAP_TARGET, justifyContent: 'center', paddingHorizontal: 4 }}>
              <T muted variant="label">
                ✕
              </T>
            </Pressable>
          ) : null}
        </View>
      ))}
      <Button small label="+ Chapter" color={HUD.muted} onPress={() => setChapters((cs) => [...cs, { title: '' }])} />
      {!openLeft ? (
        <T muted variant="caption">
          Keep at least one unfinished chapter.
        </T>
      ) : null}
    </EditModal>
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
  if (!open) return <Button label="+ Add Mission" color={HUD.pink} filled width="50%" onPress={() => setOpen(true)} />;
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
    <View style={{ gap: 10, paddingTop: 4 }}>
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
  );
}

function MyStory() {
  const { state, today, dispatch } = useGame();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingStory = state.stories.find((s) => s.id === editingId);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const removingStory = state.stories.find((s) => s.id === removingId);
  const [finishing, setFinishing] = useState<{ storyId: string; chapterId: string } | null>(null);
  const finishingStory = state.stories.find((s) => s.id === finishing?.storyId);
  const active = state.stories.filter((s) => !s.completedOn);
  const done = state.stories.filter((s) => s.completedOn);
  return (
    <Panel title="My story" big>
      <View style={{ marginBottom: SECTION_INTRO_GAP }}>
        <T muted variant="label">
          Your own long-term goals, split into chapters. {STORY_CHAPTER_XP} XP per chapter, {STORY_COMPLETE_BONUS_XP} XP bonus for finishing.
        </T>
      </View>
      {active.map((s) => {
        const finished = s.chapters.filter((c) => c.doneOn).length;
        const next = s.chapters.find((c) => !c.doneOn);
        return (
          <View key={s.id} style={[{ gap: 6 }, ENTRY_CARD]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <StatIcon stat={s.stat} />
              <View style={{ flex: 1 }}>
                <Text style={ITEM_TITLE}>{s.title.toUpperCase()}</Text>
                <View style={{ flexDirection: 'row', gap: 18 }}>
                  <TextAction label="Edit" a11y={`Edit ${s.title}`} onPress={() => setEditingId(s.id)} />
                  <TextAction label="Remove" a11y={`Remove ${s.title}`} onPress={() => setRemovingId(s.id)} />
                </View>
              </View>
              <T muted variant="caption">
                {finished}/{s.chapters.length}
              </T>
            </View>
            <Bar value={finished / s.chapters.length} color={HUD[s.stat]} height={6} />
            {s.chapters.map((c, i) => (
              <Pressable
                key={c.id}
                // Tick the next chapter to finish it; tap a finished one to unmark it.
                disabled={!c.doneOn && c !== next}
                onPress={() => {
                  if (c.doneOn) dispatch({ type: 'uncompleteChapter', storyId: s.id, chapterId: c.id });
                  // The last chapter finishes the story for good, so it asks first.
                  else if (finished === s.chapters.length - 1) setFinishing({ storyId: s.id, chapterId: c.id });
                  else dispatch({ type: 'completeChapter', date: today, storyId: s.id, chapterId: c.id });
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!c.doneOn, disabled: !c.doneOn && c !== next }}
                style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingLeft: 4 }}>
                <T color={c.doneOn ? HUD[s.stat] : HUD.muted}>{c.doneOn ? '■' : '□'}</T>
                <Text
                  style={{
                    ...TYPE.label,
                    flexShrink: 1,
                    color: c.doneOn ? HUD.muted : HUD.text,
                    textDecorationLine: c.doneOn ? 'line-through' : 'none',
                  }}>
                  Ch. {i + 1}: {c.title}
                  {c === next ? <Text style={{ color: HUD.muted, textDecorationLine: 'none' }}>  · tap when done</Text> : null}
                </Text>
              </Pressable>
            ))}
          </View>
        );
      })}
      {done.length ? (
        // Finished stories sit as a tight list rather than spaced like cards.
        <View style={{ gap: 2 }}>
          {done.map((s) => (
            <T key={s.id} variant="label" color={HUD[s.stat]}>
              ★ {s.title} · finished {s.completedOn}
            </T>
          ))}
        </View>
      ) : null}
      <ConfirmModal
        visible={!!removingStory}
        title="Remove?"
        message={`Are you sure you want to remove "${removingStory?.title ?? ''}"? XP you already earned from it stays.`}
        onCancel={() => setRemovingId(null)}
        onConfirm={() => {
          if (removingId) dispatch({ type: 'removeStory', storyId: removingId });
          setRemovingId(null);
        }}
      />
      <ConfirmModal
        visible={!!finishingStory}
        title="Storyline complete?"
        message={`That's every chapter. Is "${(finishingStory?.title ?? '').toUpperCase()}" complete?`}
        confirmLabel="Done"
        confirmColor={HUD.pink}
        onCancel={() => setFinishing(null)}
        onConfirm={() => {
          if (finishing) dispatch({ type: 'completeChapter', date: today, ...finishing });
          setFinishing(null);
        }}
      />
      {editingStory ? <EditStoryModal story={editingStory} onClose={() => setEditingId(null)} /> : null}
      {adding ? (
        <NewStoryForm onDone={() => setAdding(false)} />
      ) : (
        <Button label="+ Add Story" color={HUD.pink} filled width="50%" onPress={() => setAdding(true)} />
      )}
    </Panel>
  );
}

export default function MissionsScreen() {
  const { state, today } = useGame();
  // Pick today's board from scores before today's completions, so finishing a mission doesn't reshuffle the list.
  const stats = computeStats({ ...state, missions: state.missions.filter((m) => m.acceptedOn !== today) }, today);
  const scores = {
    health: stats.health.score,
    money: stats.money.score,
    skills: stats.skills.score,
    reputation: stats.reputation.score,
  };
  const board = dailyBoard(today, scores).map((m) => withEdits(m, state.hustleEdits));
  const optional = [...optionalBoard(today, scores).map((m) => withEdits(m, state.hustleEdits)), ...state.sideJobs];
  const custom = state.missions.filter((m) => m.id.startsWith('custom:') && m.acceptedOn === today);
  const motivation = currentMotivation(today);
  const todayLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <Screen gap={24}>
      <Panel
        title="TODAY'S MISSIONS"
        big
        leading={<Image source={AVATAR} style={AVATAR_STYLE} accessibilityLabel="Your avatar" />}
        subtitle={<Text style={{ color: HUD.header, ...TYPE.label, fontWeight: '700', letterSpacing: 0.3 }}>{todayLabel.toUpperCase()}</Text>}>
        <Text style={{ color: HUD.text, ...TYPE.label, fontWeight: '500' }}>
          {motivation.lead}{' '}
          <Text style={{ color: HUD.pink, fontWeight: '700' }}>{motivation.push}</Text>
        </Text>
        <CalendarHustles />
        {board
          .filter((m) => !state.dismissed.includes(`${m.id}@${today}`))
          .map((m) => (
            <MissionRow key={m.id} m={m} removable editable card />
          ))}
        {custom.map((m) => (
          <MissionRow key={m.id} m={m} removable editable card />
        ))}
        <AddHustle />
      </Panel>

      <MyStory />

      <Panel title="Side jobs" big>
        <View style={{ marginBottom: SECTION_INTRO_GAP }}>
          <T muted variant="label">Side jobs for extra XP. Increase your skills and reputation.</T>
        </View>
        {optional.map((m) => (
          <MissionRow key={m.id} m={m} optional editable card removable={m.id.startsWith('side:')} />
        ))}
        <AddSideJob />
      </Panel>
    </Screen>
  );
}
