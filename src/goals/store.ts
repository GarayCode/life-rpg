import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import { useGame } from '@/data/store';
import type { MissionTemplate } from '@/game/missions';
import type { StatKey } from '@/hud/palette';

import { METRICS, awardActions, habitMet, milestoneChapters, milestonesReached, moneyFeed, saved, type Budget, type Expense, type Goal, type Habit, type HabitMetric, type SavingsGoal } from './model';

/** Kept apart from the main save so removing Goals leaves the rest of the game untouched. */
const STORAGE_KEY = 'life-rpg/goals/v1';

export type GoalsState = { goals: Goal[]; habits: Habit[]; budgets: Budget[]; expenses: Expense[]; savings: SavingsGoal[] };

export const EMPTY: GoalsState = { goals: [], habits: [], budgets: [], expenses: [], savings: [] };

/** XP for the first savings deposit of a day. */
export const SAVINGS_DEPOSIT_XP = 30;
/** XP for finishing a savings goal. */
export const SAVINGS_DONE_XP = 150;
/** XP for hitting a measurable goal's target (on top of the Story chapters). */
export const GOAL_DONE_XP = 100;

let current: GoalsState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      if (raw) {
        current = { ...EMPTY, ...(JSON.parse(raw) as Partial<GoalsState>) };
        emit();
      }
    })
    .catch(() => {});
}

function set(fn: (s: GoalsState) => GoalsState) {
  current = fn(current);
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
  emit();
}

const subscribe = (l: () => void) => {
  load();
  listeners.add(l);
  return () => listeners.delete(l);
};

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function useMoneyFeed() {
  const goals = useSyncExternalStore(subscribe, () => current, () => current);
  const { today, dispatch } = useGame();
  const feed = useMemo(() => JSON.stringify(moneyFeed(goals, today)), [goals, today]);
  useEffect(() => {
    const data = JSON.parse(feed);
    if (Object.keys(data).length) dispatch({ type: 'setMoney', data, date: today });
  }, [feed, today, dispatch]);
}

export function useGoals() {
  const goals = useSyncExternalStore(subscribe, () => current, () => current);
  const { state, today, dispatch } = useGame();

  const award = useCallback(
    (m: MissionTemplate) => awardActions(state, today, m).forEach(dispatch),
    [state, today, dispatch],
  );

  const actions = useMemo(
    () => ({
      addGoal(g: { title: string; stat: StatKey; unit: string; start: number; target: number; deadline?: string; makeStory: boolean; routine?: 'daily' | 'weekdays' | 'weekly' }) {
        const title = g.title.trim();
        if (!title || g.start === g.target) return;
        const goal: Goal = {
          id: newId(),
          title,
          stat: g.stat,
          unit: g.unit.trim(),
          start: g.start,
          target: g.target,
          ...(g.deadline ? { deadline: g.deadline } : {}),
          createdOn: today,
          checkIns: [],
        };
        if (g.makeStory) {
          goal.storyTitle = title;
          dispatch({ type: 'addStory', date: today, title, stat: g.stat, chapters: milestoneChapters(goal) });
        }
        if (g.routine) {
          goal.routineTitle = `Work on: ${title}`;
          const rule = g.routine === 'weekly' ? { kind: 'weekly' as const, days: [new Date(`${today}T00:00:00Z`).getUTCDay()] } : { kind: g.routine };
          dispatch({ type: 'addRoutine', date: today, routine: { title: goal.routineTitle, stat: g.stat, xp: 30, rule, startsOn: today } });
        }
        set((s) => ({ ...s, goals: [...s.goals, goal] }));
      },
      checkIn(id: string, value: number) {
        const goal = current.goals.find((x) => x.id === id);
        if (!goal || !Number.isFinite(value)) return;
        const before = milestonesReached(goal);
        const updated: Goal = { ...goal, checkIns: [...goal.checkIns.filter((c) => c.date !== today), { date: today, value }] };
        const after = milestonesReached(updated);
        // Reaching a milestone ticks the matching Story chapter (which pays its usual XP).
        const story = goal.storyTitle ? state.stories.find((s) => s.title === goal.storyTitle && !s.completedOn) : undefined;
        if (story) {
          for (let i = 0; i < Math.min(after, story.chapters.length); i++) {
            const c = story.chapters[i];
            if (!c.doneOn) dispatch({ type: 'completeChapter', date: today, storyId: story.id, chapterId: c.id });
          }
        }
        if (after === 4 && before < 4 && !goal.completedOn) {
          updated.completedOn = today;
          award({ id: `goal:${goal.id}`, stat: goal.stat, tier: 'job', title: `Goal hit: ${goal.title}`, xp: GOAL_DONE_XP });
        }
        set((s) => ({ ...s, goals: s.goals.map((x) => (x.id === id ? updated : x)) }));
      },
      removeGoal(id: string, alsoLinked: boolean) {
        const goal = current.goals.find((x) => x.id === id);
        if (!goal) return;
        if (alsoLinked && goal.routineTitle) {
          state.routines.filter((r) => r.title === goal.routineTitle).forEach((r) => dispatch({ type: 'removeRoutine', date: today, id: r.id }));
        }
        set((s) => ({ ...s, goals: s.goals.filter((x) => x.id !== id) }));
      },

      addHabit(h: { metric: HabitMetric; title?: string; stat?: StatKey; target?: number }) {
        const info = METRICS[h.metric];
        const habit: Habit = {
          id: newId(),
          title: (h.title ?? '').trim() || info.label,
          metric: h.metric,
          stat: h.stat ?? info.stat,
          target: h.target ?? info.target,
          dir: info.dir,
          xp: 20,
          createdOn: today,
          log: {},
        };
        set((s) => ({ ...s, habits: [...s.habits, habit] }));
      },
      logHabit(id: string, value: number) {
        const habit = current.habits.find((x) => x.id === id);
        if (!habit || !Number.isFinite(value) || value < 0) return;
        const health = METRICS[habit.metric].health;
        if (health) dispatch({ type: 'logHealth', date: today, data: health(value) });
        if (habitMet(habit, value)) award({ id: `habit:${habit.id}`, stat: habit.stat, tier: 'hustle', title: `Habit: ${habit.title}`, xp: habit.xp });
        set((s) => ({ ...s, habits: s.habits.map((x) => (x.id === id ? { ...x, log: { ...x.log, [today]: value } } : x)) }));
      },
      removeHabit(id: string) {
        set((s) => ({ ...s, habits: s.habits.filter((x) => x.id !== id) }));
      },

      saveBudget(category: string, monthly: number) {
        const name = category.trim();
        if (!name || !(monthly > 0)) return;
        set((s) => {
          const existing = s.budgets.find((b) => b.category.toLowerCase() === name.toLowerCase());
          return existing
            ? { ...s, budgets: s.budgets.map((b) => (b === existing ? { ...b, monthly } : b)) }
            : { ...s, budgets: [...s.budgets, { id: newId(), category: name, monthly }] };
        });
      },
      removeBudget(id: string) {
        set((s) => ({ ...s, budgets: s.budgets.filter((b) => b.id !== id) }));
      },
      addExpense(amount: number, category: string, note?: string) {
        if (!(amount > 0)) return;
        const e: Expense = { id: newId(), date: today, amount: Math.round(amount * 100) / 100, category: category.trim() || 'Other', ...(note?.trim() ? { note: note.trim() } : {}) };
        set((s) => ({ ...s, expenses: [...s.expenses, e] }));
      },
      removeExpense(id: string) {
        set((s) => ({ ...s, expenses: s.expenses.filter((e) => e.id !== id) }));
      },
      addSavingsGoal(name: string, target: number) {
        const n = name.trim();
        if (!n || !(target > 0)) return;
        set((s) => ({ ...s, savings: [...s.savings, { id: newId(), name: n, target, deposits: [] }] }));
      },
      deposit(id: string, amount: number) {
        const goal = current.savings.find((x) => x.id === id);
        if (!goal || !Number.isFinite(amount) || amount === 0) return;
        const updated: SavingsGoal = { ...goal, deposits: [...goal.deposits, { date: today, amount }] };
        if (amount > 0) award({ id: 'fin:save', stat: 'money', tier: 'hustle', title: 'Put money into savings', xp: SAVINGS_DEPOSIT_XP });
        if (!goal.completedOn && saved(updated) >= goal.target) {
          updated.completedOn = today;
          award({ id: `fin:${goal.id}`, stat: 'money', tier: 'job', title: `Savings goal reached: ${goal.name}`, xp: SAVINGS_DONE_XP });
        }
        set((s) => ({ ...s, savings: s.savings.map((x) => (x.id === id ? updated : x)) }));
      },
      removeSavingsGoal(id: string) {
        set((s) => ({ ...s, savings: s.savings.filter((x) => x.id !== id) }));
      },
    }),
    [state, today, dispatch, award],
  );

  return { ...goals, today, game: state, ...actions };
}
