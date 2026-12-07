import { clamp01, combine, type SubScore } from './core';
import type { StatResult } from './health';

/** A 30-day money snapshot, from Plaid or manual accounts. Missing fields mean "no data". */
export type MoneySnapshot = {
  income30?: number;
  spending30?: number;
  liquidCash?: number;
  avgMonthlySpending?: number;
  monthlyDebtPayments?: number;
  /** 0-1, across all credit cards. */
  creditUtilization?: number;
  budgetsKept?: number;
  budgetsTotal?: number;
  /** Net worth readings over the last 90 days, oldest first. */
  netWorth?: { date: string; value: number }[];
};

export const MONEY_WEIGHTS = { savings: 0.3, safetyNet: 0.25, debt: 0.2, budget: 0.15, netWorth: 0.1 } as const;

export const TARGET_SAVINGS_RATE = 0.2;
export const TARGET_SAFETY_MONTHS = 6;
export const MAX_HEALTHY_DTI = 0.36;

function savings(m: MoneySnapshot): number | null {
  if (m.income30 === undefined || m.spending30 === undefined || m.income30 <= 0) return null;
  return clamp01((m.income30 - m.spending30) / m.income30 / TARGET_SAVINGS_RATE);
}

function safetyNet(m: MoneySnapshot): number | null {
  if (m.liquidCash === undefined || !m.avgMonthlySpending) return null;
  return clamp01(m.liquidCash / m.avgMonthlySpending / TARGET_SAFETY_MONTHS);
}

function debt(m: MoneySnapshot): number | null {
  if (m.monthlyDebtPayments === undefined || !m.income30) return null;
  let s = 1 - m.monthlyDebtPayments / m.income30 / MAX_HEALTHY_DTI;
  if (m.creditUtilization !== undefined && m.creditUtilization > 0.3) s -= m.creditUtilization - 0.3;
  return clamp01(s);
}

function budget(m: MoneySnapshot): number | null {
  if (!m.budgetsTotal || m.budgetsKept === undefined) return null;
  return clamp01(m.budgetsKept / m.budgetsTotal);
}

/** Flat = 0.5; a 10% rise over the window = 1.0; a 10% fall = 0. */
function netWorthTrend(m: MoneySnapshot): number | null {
  const series = m.netWorth ?? [];
  if (series.length < 2) return null;
  const first = series[0].value;
  const last = series[series.length - 1].value;
  const base = Math.max(Math.abs(first), 1000); // avoid huge swings near zero net worth
  return clamp01(0.5 + ((last - first) / base) * 5);
}

export function moneyScore(m: MoneySnapshot): StatResult {
  const subs: SubScore[] = [
    { key: 'savings', weight: MONEY_WEIGHTS.savings, value: savings(m) },
    { key: 'safetyNet', weight: MONEY_WEIGHTS.safetyNet, value: safetyNet(m) },
    { key: 'debt', weight: MONEY_WEIGHTS.debt, value: debt(m) },
    { key: 'budget', weight: MONEY_WEIGHTS.budget, value: budget(m) },
    { key: 'netWorth', weight: MONEY_WEIGHTS.netWorth, value: netWorthTrend(m) },
  ];
  return { score: combine(subs), subs };
}
