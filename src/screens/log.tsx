/**
 * Log screen: HIDDEN for now (not a route, no tab).
 * To restore: move this file back to src/app/log.tsx and re-add the "log"
 * trigger in src/components/app-tabs.tsx and app-tabs.web.tsx, plus an
 * entry in src/components/top-nav.web.tsx (see git history).
 * Stored data it writes (health, money, skills, heat) is untouched.
 */
import { useState } from 'react';
import { View } from 'react-native';

import type { HealthDay, HeatEventType, MoneySnapshot } from '@/engine';
import { skillLevel } from '@/engine';
import { useGame } from '@/data/store';
import { HUD } from '@/hud/palette';
import { Button, Field, Panel, Screen, T, styles } from '@/hud/ui';

/** Parses a typed number; empty or invalid input means "not entered". */
const num = (s: string): number | undefined => {
  const n = Number(s.replace(/[$,\s]/g, ''));
  return s.trim() === '' || !Number.isFinite(n) ? undefined : n;
};

function compact<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

type Form = Record<string, string>;

function useForm(initial: Form) {
  const [form, setForm] = useState(initial);
  const bind = (key: string) => ({
    value: form[key] ?? '',
    onChangeText: (v: string) => setForm((f) => ({ ...f, [key]: v })),
    keyboardType: 'decimal-pad' as const,
  });
  return { form, bind, clear: () => setForm(initial) };
}

function HealthLog() {
  const { dispatch, today } = useGame();
  const { form, bind, clear } = useForm({});
  const save = () => {
    const data: Omit<HealthDay, 'date'> = compact({
      steps: num(form.steps ?? ''),
      activeMinutes: num(form.active ?? ''),
      sleepHours: num(form.sleep ?? ''),
      weightKg: num(form.weight ?? ''),
      waterMl: num(form.water ?? ''),
      alcoholDrinks: num(form.drinks ?? ''),
    });
    if (Object.keys(data).length) dispatch({ type: 'logHealth', date: today, data });
    clear();
  };
  return (
    <Panel title="Health · today">
      <View style={styles.row}>
        <Field label="Steps" placeholder="8000" {...bind('steps')} />
        <Field label="Active minutes" placeholder="30" {...bind('active')} />
        <Field label="Sleep (hours)" placeholder="7.5" {...bind('sleep')} />
        <Field label="Weight (kg)" placeholder="80" {...bind('weight')} />
        <Field label="Water (ml)" placeholder="2000" {...bind('water')} />
        <Field label="Drinks" placeholder="0" {...bind('drinks')} />
      </View>
      <Button label="Save health" color={HUD.health} onPress={save} />
      <T muted variant="caption">Phone sync (Apple Health, Health Connect) arrives in M1 and fills these in for you.</T>
    </Panel>
  );
}

function MoneyLog() {
  const { dispatch, today } = useGame();
  const { form, bind, clear } = useForm({});
  const save = () => {
    const data: MoneySnapshot = compact({
      income30: num(form.income ?? ''),
      spending30: num(form.spending ?? ''),
      liquidCash: num(form.cash ?? ''),
      avgMonthlySpending: num(form.spending ?? ''),
      monthlyDebtPayments: num(form.debt ?? ''),
      creditUtilization: num(form.util ?? '') === undefined ? undefined : (num(form.util ?? '') as number) / 100,
      budgetsKept: num(form.kept ?? ''),
      budgetsTotal: num(form.total ?? ''),
    });
    dispatch({ type: 'setMoney', data, netWorth: num(form.networth ?? ''), date: today });
    clear();
  };
  return (
    <Panel title="Money · last 30 days">
      <View style={styles.row}>
        <Field label="Income ($)" {...bind('income')} />
        <Field label="Spending ($)" {...bind('spending')} />
        <Field label="Cash on hand ($)" {...bind('cash')} />
        <Field label="Debt payments ($/mo)" {...bind('debt')} />
        <Field label="Card utilisation (%)" {...bind('util')} />
        <Field label="Net worth ($)" {...bind('networth')} />
        <Field label="Budgets kept" {...bind('kept')} />
        <Field label="Budgets total" {...bind('total')} />
      </View>
      <Button label="Save money" color={HUD.money} onPress={save} />
      <T muted variant="caption">Bank sync through Plaid arrives in M2.</T>
    </Panel>
  );
}

function SkillsLog() {
  const { state, dispatch, today } = useGame();
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState<Record<string, string>>({});
  return (
    <Panel title="Skills">
      <View style={styles.row}>
        <Field label="New skill" placeholder="Spanish, Guitar, Coding…" value={name} onChangeText={setName} />
        <Button
          small
          label="Add"
          color={HUD.skills}
          onPress={() => {
            dispatch({ type: 'addSkill', name });
            setName('');
          }}
        />
      </View>
      {state.skills.map((s) => (
        <View key={s.id} style={styles.row}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <T bold>{s.name}</T>
            <T muted variant="caption">
              Level {skillLevel(s.xp)} · {s.xp} XP
            </T>
          </View>
          <Field
            label="Minutes"
            placeholder="30"
            keyboardType="number-pad"
            value={minutes[s.id] ?? ''}
            onChangeText={(v) => setMinutes((m) => ({ ...m, [s.id]: v }))}
          />
          <Button
            small
            label="Log"
            color={HUD.skills}
            onPress={() => {
              dispatch({ type: 'logPractice', date: today, skillId: s.id, minutes: num(minutes[s.id] ?? '') ?? 0 });
              setMinutes((m) => ({ ...m, [s.id]: '' }));
            }}
          />
        </View>
      ))}
    </Panel>
  );
}

function ReputationLog() {
  const { dispatch, today } = useGame();
  const [hours, setHours] = useState('');
  const add = (kind: 'endorsement' | 'work_win' | 'volunteering') => dispatch({ type: 'logReputation', entry: { date: today, kind } });
  return (
    <Panel title="Reputation">
      <View style={styles.row}>
        <Field label="Time with people (hours)" placeholder="2" value={hours} onChangeText={setHours} keyboardType="decimal-pad" />
        <Button
          small
          label="Log hangout"
          color={HUD.reputation}
          onPress={() => {
            const h = num(hours);
            if (h) dispatch({ type: 'logReputation', entry: { date: today, kind: 'crew_time', hours: h } });
            setHours('');
          }}
        />
      </View>
      <View style={styles.row}>
        <Button small label="Got endorsed" color={HUD.reputation} onPress={() => add('endorsement')} />
        <Button small label="Work win" color={HUD.reputation} onPress={() => add('work_win')} />
        <Button small label="Volunteered" color={HUD.reputation} onPress={() => add('volunteering')} />
      </View>
    </Panel>
  );
}

const HEAT_BUTTONS: { type: HeatEventType; label: string }[] = [
  { type: 'missedBill', label: 'Missed a bill' },
  { type: 'overdraft', label: 'Overdraft' },
  { type: 'budgetBlowout', label: 'Blew a budget' },
  { type: 'brokenCommitment', label: 'Broke a commitment' },
  { type: 'shortSleepStreak', label: '3 short nights' },
];

function HeatLog() {
  const { dispatch, today } = useGame();
  return (
    <Panel title="Heat · own up">
      <T muted variant="caption">Each one adds Heat. It cools off by one star every 3 clean days.</T>
      <View style={styles.row}>
        {HEAT_BUTTONS.map((b) => (
          <Button key={b.type} small label={b.label} color={HUD.heat} onPress={() => dispatch({ type: 'reportHeat', date: today, event: b.type })} />
        ))}
      </View>
    </Panel>
  );
}

export default function LogScreen() {
  return (
    <Screen>
      <HealthLog />
      <MoneyLog />
      <SkillsLog />
      <ReputationLog />
      <HeatLog />
    </Screen>
  );
}
