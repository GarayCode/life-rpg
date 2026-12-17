import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { suggestChapters } from '@/ai/suggest-chapters';
import { addDays, localToday } from '@/data/dates';
import { computeStats } from '@/data/stats';
import { withEdits, type HustleEdit } from '@/data/state';
import { useGame } from '@/data/store';
import { currentMotivation } from '@/game/motivation';
import { dailyBoard, HUSTLES, STORY_CHAPTER_XP, STORY_COMPLETE_BONUS_XP, type MissionTemplate, type Story } from '@/game/missions';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { useCelebrate } from '@/hud/celebrate';
import { ConfirmModal } from '@/hud/confirm-modal';
import { EditModal } from '@/hud/edit-modal';
import { moveTo, ReorderList } from '@/hud/reorder-list';
import { PopupActions, StatSelect } from '@/hud/popup';
import { StatIcon } from '@/hud/stat-icon';
import { Bar, Button, ENTRY_CARD, Field, ITEM_TITLE, Panel, Screen, SECTION_GAP, SECTION_INTRO_GAP, SectionIntro, SectionSubtitle, T, TextAction, styles } from '@/hud/ui';
import { TAP_TARGET, TYPE } from '@/hud/type';
import { formatTime, timeOnDate } from '@/integrations/google-calendar';
import { syncCalendar, updateCalendarMission, useCalendar } from '@/integrations/use-calendar';
import { FocusStar, RoutinesPanel, sortTodos, TodoDetails, todoMeta } from '@/todo/components';
import { FormModal } from '@/todo/form-modal';
import { routineStreak } from '@/todo/recurrence';
import { storyForMission } from '@/game/story-plan';
import { Chip, PlanFields, StoryPlanCard, StoryTag, type PlanDraft } from '@/story/components';


// eslint-disable-next-line @typescript-eslint/no-require-imports
const AVATAR = require('@/assets/images/avatar.jpg');
/** Player avatar beside TODAY'S MISSIONS: small square with a pink frame. */
const AVATAR_STYLE = { width: 58, height: 58, borderRadius: 4, borderWidth: 2, borderColor: HUD.pink } as const;

/** Done buttons share one width so the column lines up. */
const ACTION_WIDTH = 76;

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
  const [details, setDetails] = useState(false);
  const celebrate = useCelebrate();
  const routine = taken?.recurId ? state.routines.find((r) => r.id === taken.recurId) : undefined;
  const meta = taken ? todoMeta(taken, routine ? routineStreak(routine, state.missions, today).current : undefined) : '';
  const tunable = taken?.status === 'active';
  const story = taken ? storyForMission(state.stories, taken) : undefined;
  // Finished missions leave the list once confirmed (still saved for XP).
  if (taken?.status === 'completed') return null;
  const complete = () => {
    setConfirmingDone(false);
    celebrate();
    if (!taken) dispatch({ type: 'acceptMission', date: today, mission: m, optional });
    dispatch({ type: 'completeMission', date: today, id: m.id });
  };
  return (
    <View style={card ? ENTRY_CARD : null}>
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, card ? null : { paddingVertical: 6 }]}>
      <StatIcon stat={m.stat} />
      <View style={{ flex: 1 }}>
        {story ? <StoryTag story={story} /> : null}
        <Text style={ITEM_TITLE}>{m.title.toUpperCase()}</Text>
        <T muted variant="caption">
          {m.startsAt ? `${formatTime(m.startsAt)} · Calendar · ` : ''}
          {STAT_LABELS[m.stat]} · {m.xp} XP
          {m.location ? ` · ${m.location}` : ''}
        </T>
        {meta ? (
          <T variant="caption" color={HUD.header}>
            {meta}
          </T>
        ) : null}
        {removable || editable || calendar ? (
          <View style={{ flexDirection: 'row', gap: 18 }}>
            {editable || calendar ? <TextAction label="Edit" a11y={`Edit ${m.title}`} onPress={() => setEditing(true)} /> : null}
            {tunable && calendar ? <TextAction label={details ? 'Hide details' : 'Details'} a11y={`Priority, time, reminder and checklist for ${m.title}`} onPress={() => setDetails((d) => !d)} /> : null}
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
      {taken ? <FocusStar m={taken} /> : null}
      {taken?.status === 'active' && taken.started ? (
        <Button small width={ACTION_WIDTH} label="Done" color={HUD.pink} filled onPress={() => setConfirmingDone(true)} />
      ) : (
        <Button small width={ACTION_WIDTH} label="Start" color={HUD.action} onPress={() => dispatch({ type: 'startMission', date: today, mission: m, optional })} />
      )}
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
    {details && calendar && tunable && taken ? <TodoDetails m={taken} /> : null}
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
        <T muted variant="caption">Add your Google client ID to import today's appointments (see Profile).</T>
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

function StatPicker({ value, onChange }: { value: StatKey; onChange: (k: StatKey) => void }) {
  return <StatSelect value={value} onChange={onChange} />;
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

/** Edit a story: goal, stat and chapters. Chapters can be reordered; finished ones keep their done state and can't be removed. */
function EditStoryModal({ story, onClose }: { story: Story; onClose: () => void }) {
  const { dispatch } = useGame();
  const [title, setTitle] = useState(story.title);
  const [stat, setStat] = useState<StatKey>(story.stat);
  const [chapters, setChapters] = useState<{ key: string; id?: string; title: string; done?: boolean }[]>(
    story.chapters.map((c) => ({ key: c.id, id: c.id, title: c.title, done: !!c.doneOn })),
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
      <T muted variant="caption">
        Press and hold a chapter to drag it into a new order.
      </T>
      <ReorderList
        items={chapters}
        keyOf={(c) => c.key}
        onMove={(from, to) => setChapters((cs) => moveTo(cs, from, to))}
        renderItem={(c, i) => (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
            <View style={{ flex: 1 }}>
              <Field
                label={`Chapter ${i + 1}${c.done ? ' · done' : ''}`}
                value={c.title}
                onChangeText={(v) => setChapters((cs) => cs.map((x, j) => (j === i ? { ...x, title: v } : x)))}
              />
            </View>
            {/* Finished chapters can move but not be deleted; the spacer keeps the column lined up. */}
            {c.done ? (
              <View style={{ minWidth: 28 }} />
            ) : (
              <ChapterTool label="✕" a11y={`Delete chapter ${i + 1}`} onPress={() => setChapters((cs) => cs.filter((_, j) => j !== i))} />
            )}
          </View>
        )}
      />
      <Button small label="+ Chapter" color={HUD.muted} onPress={() => setChapters((cs) => [...cs, { key: `new-${Date.now().toString(36)}`, title: '' }])} />
      {!openLeft ? (
        <T muted variant="caption">
          Keep at least one unfinished chapter.
        </T>
      ) : null}
    </EditModal>
  );
}

/** Small ✕ control beside a chapter field. */
function ChapterTool({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={{ minWidth: 28, minHeight: TAP_TARGET, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.25 : 1 }}>
      <Text style={{ color: HUD.muted, fontSize: TYPE.body.fontSize }}>{label}</Text>
    </Pressable>
  );
}

function NewStoryForm({ onDone }: { onDone: () => void }) {
  const { today, dispatch } = useGame();
  const [title, setTitle] = useState('');
  const [stat, setStat] = useState<StatKey>('money');
  const [chapters, setChapters] = useState(['', '', '']);
  const [suggesting, setSuggesting] = useState(false);
  const [note, setNote] = useState('');
  const [beforeSuggest, setBeforeSuggest] = useState<string[] | null>(null);
  // Most stories are a number to hit by a date; "Just chapters" keeps the old free-form story.
  const [kind, setKind] = useState<'number' | 'chapters'>('number');
  const [draft, setDraft] = useState<PlanDraft>(null);
  const save = () => {
    if (kind === 'number' && draft) dispatch({ type: 'addStory', date: today, title, stat, chapters: [], plan: draft.plan, missions: draft.missions });
    else dispatch({ type: 'addStory', date: today, title, stat, chapters });
    onDone();
  };
  // Only runs when the player taps Suggest chapters; manual entry is the default.
  const suggest = async () => {
    if (suggesting) return;
    setSuggesting(true);
    setNote('');
    const res = await suggestChapters(title, stat);
    setSuggesting(false);
    if (res.ok) {
      setBeforeSuggest(chapters);
      setChapters(res.chapters);
      setNote('Suggested by Claude. Edit, reorder or remove any chapter.');
    } else {
      setNote(res.message);
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <Field label="Goal" placeholder={kind === 'number' ? 'Lose 10 lbs' : 'Get out of credit card debt'} value={title} onChangeText={setTitle} />
      <StatSelect value={stat} onChange={setStat} />
      <View style={{ gap: 4 }}>
        <T muted variant="caption">
          Kind of story
        </T>
        <View style={styles.row}>
          <Chip label="Hit a number by a date" on={kind === 'number'} onPress={() => setKind('number')} />
          <Chip label="Just chapters" on={kind === 'chapters'} onPress={() => setKind('chapters')} />
        </View>
      </View>
      {kind === 'number' ? (
        <>
          <PlanFields title={title} stat={stat} onChange={setDraft} />
          <PopupActions confirmLabel="Start story" onConfirm={save} onCancel={onDone} disabled={!title.trim() || !draft} />
        </>
      ) : (
      <>
      <View style={{ gap: 4 }}>
        <View style={styles.row}>
          <Button small label={suggesting ? 'Thinking…' : '✦ Suggest chapters'} color={title.trim() ? HUD.pink : HUD.muted} onPress={suggest} />
          {beforeSuggest ? (
            <TextAction
              label="Undo suggestions"
              onPress={() => {
                setChapters(beforeSuggest);
                setBeforeSuggest(null);
                setNote('');
              }}
            />
          ) : null}
        </View>
        {note ? (
          <T muted variant="caption">
            {note}
          </T>
        ) : null}
      </View>
      <ReorderList
        items={chapters}
        keyOf={(_, i) => `${i}`}
        onMove={(from, to) => setChapters((cs) => moveTo(cs, from, to))}
        renderItem={(c, i) => (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
            <View style={{ flex: 1 }}>
              <Field
                label={`Chapter ${i + 1}`}
                placeholder={i === 0 ? 'List every card and balance' : ''}
                value={c}
                onChangeText={(v) => setChapters((cs) => cs.map((x, j) => (j === i ? v : x)))}
              />
            </View>
            <ChapterTool
              label="✕"
              a11y={`Remove chapter ${i + 1}`}
              disabled={chapters.length <= 1}
              onPress={() => setChapters((cs) => cs.filter((_, j) => j !== i))}
            />
          </View>
        )}
      />
      {chapters.length > 1 ? (
        <T muted variant="caption">
          Press and hold a chapter to drag it into a new order.
        </T>
      ) : null}
      <PopupActions
        leading={<Button small label="+ Chapter" color={HUD.muted} onPress={() => setChapters((cs) => [...cs, ''])} />}
        confirmLabel="Start"
        onConfirm={save}
        onCancel={onDone}
        disabled={!title.trim()}
      />
      </>
      )}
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
    <>
    <Button label="+ Add Hustle" color={HUD.pink} filled width="50%" onPress={() => setOpen(true)} />
    <FormModal title="New hustle" onClose={() => setOpen(false)}>
    <View style={{ gap: 10 }}>
      <Field label="Hustle" placeholder="Meal prep for the week" value={title} onChangeText={setTitle} />
      <Field label="Address or place (optional, shows on Map)" placeholder="123 Main St, Chicago" value={location} onChangeText={setLocation} />
      <StatSelect value={stat} onChange={setStat} />
      <View style={styles.row}>
        {HUSTLE_SIZES.map((s) => (
          <Button key={s.xp} small label={`${s.label} · ${s.xp} XP`} color={xp === s.xp ? HUD.xp : HUD.muted} onPress={() => setXp(s.xp)} />
        ))}
      </View>
      <PopupActions confirmLabel="Add" onConfirm={add} onCancel={() => setOpen(false)} disabled={!title.trim()} />
    </View>
    </FormModal>
    </>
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
  const celebrate = useCelebrate();
  const active = state.stories.filter((s) => !s.completedOn);
  // Finished stories leave the list once confirmed; their data and XP stay saved.
  return (
    <Panel title="My story">
      <SectionIntro>
        Your own long-term goals, split into chapters. {STORY_CHAPTER_XP} XP per chapter, {STORY_COMPLETE_BONUS_XP} XP bonus for finishing.
        {active.length > 1 ? ' Press and hold a story to drag it into a new order.' : ''}
      </SectionIntro>
      <ReorderList
        items={active}
        gap={12}
        keyOf={(s) => s.id}
        onMove={(from, to) => dispatch({ type: 'moveStory', storyId: active[from].id, toIndex: to })}
        renderItem={(s) => {
          const finished = s.chapters.filter((c) => c.doneOn).length;
          const next = s.chapters.find((c) => !c.doneOn);
          const toggle = () => dispatch({ type: 'toggleStoryCollapsed', storyId: s.id });
          const chapterList = (s.collapsed ? [] : s.chapters).map((c, i) => (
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
                {c === next ? <Text style={{ color: HUD.muted, textDecorationLine: 'none' }}>  · {s.plan && c.goal !== undefined && c !== s.chapters.at(-1) ? 'ticks itself when reached' : 'tap when done'}</Text> : null}
              </Text>
            </Pressable>
          ));
          if (s.plan) {
            return (
              <StoryPlanCard
                story={s}
                onToggle={toggle}
                actions={
                  <>
                    <TextAction label="Edit" a11y={`Edit ${s.title}`} onPress={() => setEditingId(s.id)} />
                    <TextAction label="Remove" a11y={`Remove ${s.title}`} onPress={() => setRemovingId(s.id)} />
                  </>
                }>
                <View style={{ gap: 6 }}>
                  <T variant="micro" bold muted>
                    CHAPTERS · {finished}/{s.chapters.length}
                  </T>
                  {chapterList}
                </View>
              </StoryPlanCard>
            );
          }
          return (
            <View style={[{ gap: 6 }, ENTRY_CARD]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <StatIcon stat={s.stat} />
                <View style={{ flex: 1 }}>
                  <Pressable
                    onPress={toggle}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.collapsed ? 'Show' : 'Hide'} chapters of ${s.title}`}
                    accessibilityState={{ expanded: !s.collapsed }}>
                    <Text style={ITEM_TITLE}>{s.title.toUpperCase()}</Text>
                  </Pressable>
                  <View style={{ flexDirection: 'row', gap: 18 }}>
                    <TextAction label="Edit" a11y={`Edit ${s.title}`} onPress={() => setEditingId(s.id)} />
                    <TextAction label="Remove" a11y={`Remove ${s.title}`} onPress={() => setRemovingId(s.id)} />
                  </View>
                </View>
                {/* Count and chevron: tap to hide or show the chapters. */}
                <Pressable
                  onPress={toggle}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.collapsed ? 'Show' : 'Hide'} chapters of ${s.title}`}
                  accessibilityState={{ expanded: !s.collapsed }}
                  hitSlop={8}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TAP_TARGET }}>
                  <T muted variant="caption">
                    {finished}/{s.chapters.length}
                    {s.collapsed ? ' chapters' : ''}
                  </T>
                  <Text style={{ color: HUD.muted, fontSize: TYPE.label.fontSize }}>{s.collapsed ? '▸' : '▾'}</Text>
                </Pressable>
              </View>
              <Bar value={finished / s.chapters.length} color={HUD[s.stat]} height={6} />
              {chapterList}
            </View>
          );
        }}
      />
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
          if (finishing) {
            celebrate();
            dispatch({ type: 'completeChapter', date: today, ...finishing });
          }
          setFinishing(null);
        }}
      />
      {editingStory ? <EditStoryModal story={editingStory} onClose={() => setEditingId(null)} /> : null}
      <Button label="+ Add Story" color={HUD.pink} filled width="50%" onPress={() => setAdding(true)} />
      {adding ? (
        <FormModal title="New story" onClose={() => setAdding(false)}>
          <NewStoryForm onDone={() => setAdding(false)} />
        </FormModal>
      ) : null}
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
  // Only your own side jobs: they stay until you finish or remove them.
  const optional = state.sideJobs;
  const custom = sortTodos(state.missions.filter((m) => (m.id.startsWith('custom:') || m.recurId) && m.acceptedOn === today && m.status === 'active'));
  const motivation = currentMotivation(today);
  const todayLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <Screen gap={SECTION_GAP}>
      <Panel
        title="TODAY'S MISSIONS"
        leading={<Image source={AVATAR} style={AVATAR_STYLE} accessibilityLabel="Your avatar" />}
        subtitle={<SectionSubtitle>{todayLabel}</SectionSubtitle>}>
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

      <RoutinesPanel />

      <MyStory />

      <Panel title="Side jobs">
        <SectionIntro>Your own side jobs for extra XP. Each one stays until you finish it or remove it.</SectionIntro>
        {optional.map((m) => (
          <MissionRow key={m.id} m={m} optional editable card removable={m.id.startsWith('side:')} />
        ))}
        <AddSideJob />
      </Panel>
    </Screen>
  );
}
