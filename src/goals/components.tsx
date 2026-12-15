import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ConfirmModal } from '@/hud/confirm-modal';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { StatIcon } from '@/hud/stat-icon';
import { Bar, Button, Card, CardTitle, Field, Panel, SectionIntro, T, TextAction } from '@/hud/ui';

import {
  METRICS,
  STAT_KEYS,
  budgetStatus,
  buildReview,
  currentValue,
  fmtNum,
  goalPace,
  goalProgress,
  habitMet,
  habitStreak,
  saved,
  spentIn,
  type HabitMetric,
  type Period,
} from './model';
import { addDays } from '@/data/dates';
import { GOAL_DONE_XP, SAVINGS_DEPOSIT_XP, useGoals } from './store';

const num = (s: string) => {
  const n = Number(s.replace(/[$,\s]/g, ''));
  return s.trim() && Number.isFinite(n) ? n : undefined;
};
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** A row of small toggle pills. */
function Chips<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={{ borderWidth: 1, borderColor: on ? HUD.pink : HUD.panelEdge, backgroundColor: on ? HUD.pink : 'transparent', borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 }}>
            <Text style={{ color: on ? '#FFFFFF' : HUD.muted, fontSize: 13, fontWeight: '700' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const STAT_OPTIONS = STAT_KEYS.map((k) => ({ key: k, label: STAT_LABELS[k] }));

function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>{children}</View>;
}

function Label({ children }: { children: string }) {
  return (
    <T variant="caption" muted>
      {children}
    </T>
  );
}

/** Small "+ Add" button that opens a form in place. */
function AddToggle({ label, open, onPress }: { label: string; open: boolean; onPress: () => void }) {
  return open ? null : <Button label={label} color={HUD.pink} filled width="50%" onPress={onPress} />;
}

// ─── Goals ──────────────────────────────────────────────────────────────────

const PACE_COLOR = { done: HUD.success, ahead: HUD.success, on: HUD.header, behind: HUD.heat, none: HUD.muted } as const;

export function GoalsPanel() {
  const g = useGoals();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const open = g.goals.filter((x) => !x.completedOn);
  const done = g.goals.filter((x) => x.completedOn);
  return (
    <Panel title="Goals">
      <SectionIntro>
        {`Set a number to hit, like 185 → 175 lb or $0 → $2,000. Each goal can become a My Story with a chapter per milestone, and put a mission on your board. Check in to move the bar. Hitting the target pays +${GOAL_DONE_XP} XP.`}
      </SectionIntro>
      {[...open, ...done].map((goal) => (
        <GoalCard key={goal.id} id={goal.id} onRemove={() => setRemoving(goal.id)} />
      ))}
      {adding ? <NewGoalForm onDone={() => setAdding(false)} /> : <AddToggle label="+ Add Goal" open={adding} onPress={() => setAdding(true)} />}
      <ConfirmModal
        visible={removing !== null}
        title="Remove goal?"
        message="Its check-ins go away. Its Story and any XP you earned stay. Its routine mission is removed too."
        confirmLabel="Remove"
        onConfirm={() => {
          if (removing) g.removeGoal(removing, true);
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
    </Panel>
  );
}

function GoalCard({ id, onRemove }: { id: string; onRemove: () => void }) {
  const g = useGoals();
  const goal = g.goals.find((x) => x.id === id);
  const [reading, setReading] = useState('');
  if (!goal) return null;
  const value = currentValue(goal);
  const p = goalProgress(goal);
  const pace = goalPace(goal, g.today);
  const unit = goal.unit ? ` ${goal.unit}` : '';
  const story = goal.storyTitle ? g.game.stories.find((s) => s.title === goal.storyTitle) : undefined;
  const chapters = story ? `${story.chapters.filter((c) => c.doneOn).length}/${story.chapters.length} chapters` : null;
  return (
    <Card gap={8}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <StatIcon stat={goal.stat} />
        <View style={{ flex: 1 }}>
          <CardTitle>{goal.title}</CardTitle>
        </View>
        <T bold>{Math.round(p * 100)}%</T>
      </View>
      <Bar value={p} color={HUD[goal.stat]} />
      <T variant="label">
        {fmtNum(value)}
        {unit} now · target {fmtNum(goal.target)}
        {unit} · started at {fmtNum(goal.start)}
      </T>
      <T variant="caption" color={PACE_COLOR[pace.status]}>
        {pace.label}
        {goal.deadline ? ` · due ${goal.deadline}` : ''}
        {chapters ? ` · Story ${chapters}` : ''}
        {goal.routineTitle ? ' · mission on your board' : ''}
      </T>
      {goal.completedOn ? (
        <T variant="label" color={HUD.success}>
          ✓ Hit on {goal.completedOn}
        </T>
      ) : (
        <Row>
          <Field label={goal.unit ? `New reading (${goal.unit})` : "New reading"} value={reading} onChangeText={setReading} keyboardType="decimal-pad" placeholder={fmtNum(value)} />
          <Button
            small
            label="Check in"
            color={HUD.action}
            onPress={() => {
              const n = num(reading);
              if (n !== undefined) g.checkIn(goal.id, n);
              setReading('');
            }}
          />
        </Row>
      )}
      <TextAction label="Remove" onPress={onRemove} />
    </Card>
  );
}

function NewGoalForm({ onDone }: { onDone: () => void }) {
  const g = useGoals();
  const [title, setTitle] = useState('');
  const [stat, setStat] = useState<StatKey>('health');
  const [unit, setUnit] = useState('');
  const [start, setStart] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [story, setStory] = useState<'yes' | 'no'>('yes');
  const [routine, setRoutine] = useState<'none' | 'daily' | 'weekdays' | 'weekly'>('weekly');
  const s = num(start);
  const t = num(target);
  const dateOk = !deadline.trim() || (isDate(deadline.trim()) && deadline.trim() > g.today);
  const ok = title.trim() && s !== undefined && t !== undefined && s !== t && dateOk;
  return (
    <Card gap={10}>
      <CardTitle>New goal</CardTitle>
      <Field label="Goal" placeholder="Lose 10 lb" value={title} onChangeText={setTitle} />
      <Label>Stat</Label>
      <Chips options={STAT_OPTIONS} value={stat} onChange={setStat} />
      <Row>
        <Field label="Start" placeholder="185" value={start} onChangeText={setStart} keyboardType="decimal-pad" />
        <Field label="Target" placeholder="175" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
      </Row>
      <Row>
        <Field label="Unit" placeholder="lb, $, books, km" value={unit} onChangeText={setUnit} autoCapitalize="none" />
        <Field label="Deadline (optional, YYYY-MM-DD)" placeholder={addDays(g.today, 90)} value={deadline} onChangeText={setDeadline} autoCapitalize="none" />
      </Row>
      {!dateOk ? (
        <T variant="caption" color={HUD.heat}>
          Deadline needs to be a future date, like {addDays(g.today, 90)}.
        </T>
      ) : null}
      <Label>Make it a My Story with 4 milestone chapters</Label>
      <Chips options={[{ key: 'yes', label: 'Yes' }, { key: 'no', label: 'No' }]} value={story} onChange={setStory} />
      <Label>Mission on your board</Label>
      <Chips
        options={[
          { key: 'none', label: 'None' },
          { key: 'daily', label: 'Daily' },
          { key: 'weekdays', label: 'Weekdays' },
          { key: 'weekly', label: 'Weekly' },
        ]}
        value={routine}
        onChange={setRoutine}
      />
      <Row>
        <Button
          label="Save Goal"
          color={ok ? HUD.pink : HUD.panelEdge}
          filled
          onPress={() => {
            if (!ok) return;
            g.addGoal({ title, stat, unit, start: s!, target: t!, deadline: deadline.trim() || undefined, makeStory: story === 'yes', routine: routine === 'none' ? undefined : routine });
            onDone();
          }}
        />
        <Button label="Cancel" plain color={HUD.muted} onPress={onDone} />
      </Row>
    </Card>
  );
}

// ─── Habits ─────────────────────────────────────────────────────────────────

const METRIC_OPTIONS = (Object.keys(METRICS) as HabitMetric[]).map((k) => ({ key: k, label: METRICS[k].label }));

export function HabitsPanel() {
  const g = useGoals();
  const [adding, setAdding] = useState(false);
  return (
    <Panel title="Habits">
      <SectionIntro>
        Log once a day. Hitting the target pays XP to the habit’s stat and keeps the streak going. Sleep, workouts, steps, water and alcohol also
        update your Health stat.
      </SectionIntro>
      {g.habits.map((h) => (
        <HabitCard key={h.id} id={h.id} />
      ))}
      {adding ? <NewHabitForm onDone={() => setAdding(false)} /> : <AddToggle label="+ Add Habit" open={adding} onPress={() => setAdding(true)} />}
    </Panel>
  );
}

function HabitCard({ id }: { id: string }) {
  const g = useGoals();
  const h = g.habits.find((x) => x.id === id);
  const [value, setValue] = useState('');
  if (!h) return null;
  const info = METRICS[h.metric];
  const today = h.log[g.today];
  const met = habitMet(h, today);
  const { current, best } = habitStreak(h, g.today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(g.today, i - 6));
  const spentToday = h.metric === 'spending' ? spentIn(g.expenses, g.today, g.today) : undefined;
  const cmp = h.dir === 'atLeast' ? '≥' : '≤';
  const unit = info.unit === '$' ? '' : ` ${info.unit}`;
  const tgt = info.unit === '$' ? money(h.target) : `${fmtNum(h.target)}${unit}`;
  return (
    <Card gap={8} noAccent>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <StatIcon stat={h.stat} />
        <View style={{ flex: 1 }}>
          <CardTitle>{h.title}</CardTitle>
          <T variant="caption" muted>
            {h.metric === 'custom' ? 'Do it today' : `Target ${cmp} ${tgt}`} · +{h.xp} XP · 🔥 {current} (best {best})
          </T>
        </View>
        {met ? <T bold color={HUD.success}>✓</T> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {week.map((d) => {
          const v = h.log[d];
          const ok = habitMet(h, v);
          return (
            <View key={d} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <View style={{ height: 8, alignSelf: 'stretch', borderRadius: 4, backgroundColor: ok ? HUD[h.stat] : v !== undefined ? HUD.heat : HUD.panelEdge }} />
              <Text style={{ color: d === g.today ? HUD.text : HUD.muted, fontSize: 10 }}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(`${d}T00:00:00Z`).getUTCDay()]}</Text>
            </View>
          );
        })}
      </View>
      {h.metric === 'custom' ? (
        met ? null : <Button small label="Done today" color={HUD.action} width="50%" onPress={() => g.logHabit(h.id, 1)} />
      ) : (
        <Row>
          <Field
            label={today !== undefined ? `Today: ${fmtNum(today)}${unit}. Update` : `Today${info.unit === '$' ? ' ($)' : ` (${info.unit})`}`}
            value={value}
            onChangeText={setValue}
            keyboardType="decimal-pad"
            placeholder={spentToday !== undefined ? fmtNum(spentToday) : ''}
          />
          <Button
            small
            label="Log"
            color={HUD.action}
            onPress={() => {
              const n = num(value) ?? spentToday;
              if (n !== undefined) g.logHabit(h.id, n);
              setValue('');
            }}
          />
        </Row>
      )}
      {h.metric === 'spending' ? (
        <T variant="caption" muted>
          {`Logged in Finance today: ${money(spentToday ?? 0)}. Tap Log with the box empty to use that.`}
        </T>
      ) : null}
      <TextAction label="Remove" onPress={() => g.removeHabit(h.id)} />
    </Card>
  );
}

function NewHabitForm({ onDone }: { onDone: () => void }) {
  const g = useGoals();
  const [metric, setMetric] = useState<HabitMetric>('sleep');
  const [title, setTitle] = useState('');
  const [stat, setStat] = useState<StatKey>('skills');
  const [target, setTarget] = useState('');
  const info = METRICS[metric];
  const custom = metric === 'custom';
  return (
    <Card gap={10}>
      <CardTitle>New habit</CardTitle>
      <Chips options={METRIC_OPTIONS} value={metric} onChange={setMetric} />
      {custom ? (
        <>
          <Field label="Habit" placeholder="Read 20 pages" value={title} onChangeText={setTitle} />
          <Label>Stat</Label>
          <Chips options={STAT_OPTIONS} value={stat} onChange={setStat} />
        </>
      ) : (
        <Field
          label={`Daily target: ${info.dir === 'atLeast' ? 'at least' : 'at most'} (${info.unit})`}
          placeholder={String(info.target)}
          value={target}
          onChangeText={setTarget}
          keyboardType="decimal-pad"
        />
      )}
      <Row>
        <Button
          label="Save Habit"
          color={!custom || title.trim() ? HUD.pink : HUD.panelEdge}
          filled
          onPress={() => {
            if (custom && !title.trim()) return;
            g.addHabit(custom ? { metric, title, stat } : { metric, target: num(target) });
            onDone();
          }}
        />
        <Button label="Cancel" plain color={HUD.muted} onPress={onDone} />
      </Row>
    </Card>
  );
}

// ─── Finance ────────────────────────────────────────────────────────────────

export function FinancePanel() {
  const g = useGoals();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [addingBudget, setAddingBudget] = useState(false);
  const [addingSavings, setAddingSavings] = useState(false);
  const status = budgetStatus(g.budgets, g.expenses, g.today);
  const recent = [...g.expenses].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
  const categories = [...g.budgets.map((b) => b.category), 'Other'];
  const monthLabel = new Date(`${g.today}T00:00:00Z`).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  return (
    <Panel title="Finance">
      <SectionIntro>
        {`Budgets, spending and savings goals. Staying inside your budgets and your 30-day spending feed the Money stat. Each day you add to savings pays +${SAVINGS_DEPOSIT_XP} XP.`}
      </SectionIntro>

      <CardTitle color={HUD.header}>{`Budgets · ${monthLabel}`}</CardTitle>
      {status.map(({ budget, spent, left, kept }) => (
        <Card key={budget.id} gap={6} noAccent>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T bold>{budget.category}</T>
            <T variant="label" color={kept ? HUD.text : HUD.health}>
              {money(spent)} / {money(budget.monthly)}
            </T>
          </View>
          <Bar value={spent / budget.monthly} color={kept ? HUD.money : HUD.health} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T variant="caption" muted>
              {kept ? `${money(left)} left` : `${money(-left)} over`}
            </T>
            <TextAction label="Remove" onPress={() => g.removeBudget(budget.id)} />
          </View>
        </Card>
      ))}
      {addingBudget ? <NewBudgetForm onDone={() => setAddingBudget(false)} /> : <AddToggle label="+ Add Budget" open={false} onPress={() => setAddingBudget(true)} />}

      <CardTitle color={HUD.header}>Log spending</CardTitle>
      <Card gap={10} noAccent>
        <Row>
          <Field label="Amount ($)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="12.50" />
          <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Lunch" />
        </Row>
        <Label>Category</Label>
        <Chips options={categories.map((c) => ({ key: c, label: c }))} value={category || 'Other'} onChange={setCategory} />
        <Button
          small
          label="Log Spending"
          color={HUD.action}
          width="50%"
          onPress={() => {
            const n = num(amount);
            if (n !== undefined) g.addExpense(n, category || 'Other', note);
            setAmount('');
            setNote('');
          }}
        />
        {recent.length ? (
          <View style={{ gap: 4 }}>
            {recent.map((e) => (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <T variant="label">
                    {money(e.amount)} · {e.category}
                    {e.note ? ` · ${e.note}` : ''}
                  </T>
                </View>
                <T variant="caption" muted>
                  {e.date === g.today ? 'Today' : e.date.slice(5)}
                </T>
                <TextAction label="✕" a11y="Remove spending" onPress={() => g.removeExpense(e.id)} />
              </View>
            ))}
            <T variant="caption" muted>{`Last 30 days: ${money(spentIn(g.expenses, addDays(g.today, -29), g.today))}`}</T>
          </View>
        ) : null}
      </Card>

      <CardTitle color={HUD.header}>Savings goals</CardTitle>
      {g.savings.map((s) => (
        <SavingsCard key={s.id} id={s.id} />
      ))}
      {addingSavings ? <NewSavingsForm onDone={() => setAddingSavings(false)} /> : <AddToggle label="+ Add Savings Goal" open={false} onPress={() => setAddingSavings(true)} />}
    </Panel>
  );
}

function NewBudgetForm({ onDone }: { onDone: () => void }) {
  const g = useGoals();
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState('');
  return (
    <Card gap={10}>
      <Row>
        <Field label="Category" placeholder="Food" value={category} onChangeText={setCategory} />
        <Field label="Monthly limit ($)" placeholder="400" value={limit} onChangeText={setLimit} keyboardType="decimal-pad" />
      </Row>
      <Row>
        <Button
          small
          label="Save Budget"
          color={HUD.pink}
          filled
          onPress={() => {
            const n = num(limit);
            if (n !== undefined) g.saveBudget(category, n);
            onDone();
          }}
        />
        <Button small label="Cancel" plain color={HUD.muted} onPress={onDone} />
      </Row>
    </Card>
  );
}

function SavingsCard({ id }: { id: string }) {
  const g = useGoals();
  const s = g.savings.find((x) => x.id === id);
  const [amount, setAmount] = useState('');
  if (!s) return null;
  const have = saved(s);
  return (
    <Card gap={8} noAccent>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T bold>{s.name}</T>
        <T variant="label">
          {money(have)} / {money(s.target)}
        </T>
      </View>
      <Bar value={have / s.target} color={HUD.money} />
      {s.completedOn ? (
        <T variant="caption" color={HUD.success}>
          ✓ Reached on {s.completedOn}
        </T>
      ) : (
        <Row>
          <Field label="Add to savings ($)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="50" />
          <Button
            small
            label="Deposit"
            color={HUD.action}
            onPress={() => {
              const n = num(amount);
              if (n !== undefined) g.deposit(s.id, n);
              setAmount('');
            }}
          />
        </Row>
      )}
      <TextAction label="Remove" onPress={() => g.removeSavingsGoal(s.id)} />
    </Card>
  );
}

function NewSavingsForm({ onDone }: { onDone: () => void }) {
  const g = useGoals();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  return (
    <Card gap={10}>
      <Row>
        <Field label="Saving for" placeholder="Emergency fund" value={name} onChangeText={setName} />
        <Field label="Target ($)" placeholder="2000" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
      </Row>
      <Row>
        <Button
          small
          label="Save"
          color={HUD.pink}
          filled
          onPress={() => {
            const n = num(target);
            if (n !== undefined) g.addSavingsGoal(name, n);
            onDone();
          }}
        />
        <Button small label="Cancel" plain color={HUD.muted} onPress={onDone} />
      </Row>
    </Card>
  );
}

// ─── Review ─────────────────────────────────────────────────────────────────

function Change({ value }: { value: number | null }) {
  if (value === null) return <T variant="caption" muted>new</T>;
  const pct = Math.round(value * 100);
  if (pct === 0) return <T variant="caption" muted>→ 0%</T>;
  return (
    <T variant="caption" bold color={pct > 0 ? HUD.success : HUD.heat}>
      {pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%
    </T>
  );
}

/** Daily XP as tiny bars, tallest day = full height. */
function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: values.length > 10 ? 1 : 3, height: 24 }}>
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, height: Math.max(2, (v / max) * 24), backgroundColor: v ? color : HUD.panelEdge, borderRadius: 1 }} />
      ))}
    </View>
  );
}

export function ReviewPanel() {
  const g = useGoals();
  const [period, setPeriod] = useState<Period>('week');
  const r = useMemo(() => buildReview(period, g.today, g.game, g), [period, g]);
  const prevLabel = period === 'week' ? 'last week' : 'last month';
  const totalChange = r.prevXp > 0 ? (r.totalXp - r.prevXp) / r.prevXp : null;
  return (
    <Panel title="Review">
      <SectionIntro>How this week or month compares with the one before, per stat.</SectionIntro>
      <Chips
        options={[
          { key: 'week', label: 'Week' },
          { key: 'month', label: 'Month' },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <Card gap={6}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <CardTitle>{r.label}</CardTitle>
          <Change value={totalChange} />
        </View>
        <T variant="label">
          {r.totalXp.toLocaleString('en-US')} XP earned · {r.prevXp.toLocaleString('en-US')} {prevLabel}
        </T>
        <T variant="label" muted>
          {r.missions.done} missions done{r.missions.missed ? ` · ${r.missions.missed} missed` : ''}
          {r.spent || r.prevSpent ? ` · ${money(r.spent)} spent (${money(r.prevSpent)} ${prevLabel})` : ''}
        </T>
      </Card>
      {r.stats.map((s) => (
        <Card key={s.stat} gap={6} noAccent>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <StatIcon stat={s.stat} size={28} />
            <View style={{ flex: 1 }}>
              <T bold>{STAT_LABELS[s.stat]}</T>
            </View>
            <T variant="label">{s.xp} XP</T>
            <Change value={s.change} />
          </View>
          <Spark values={s.daily} color={HUD[s.stat]} />
        </Card>
      ))}
      {r.habits.length ? (
        <Card gap={4} noAccent>
          <T bold>Habits</T>
          {r.habits.map((h, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T variant="label">{h.title}</T>
              <T variant="label" color={h.of && h.hit / h.of >= 0.7 ? HUD.success : HUD.muted}>
                {h.hit}/{h.of} days
              </T>
            </View>
          ))}
        </Card>
      ) : null}
      {r.goals.length ? (
        <Card gap={4} noAccent>
          <T bold>Goals</T>
          {r.goals.map((x, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <T variant="label">{x.title}</T>
              </View>
              <T variant="label" muted>
                {x.moved > 0 ? '+' : ''}
                {fmtNum(x.moved)}
                {x.unit ? ` ${x.unit}` : ''} · {Math.round(x.progress * 100)}%
              </T>
            </View>
          ))}
        </Card>
      ) : null}
    </Panel>
  );
}
