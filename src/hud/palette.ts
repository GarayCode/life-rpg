/** Original "night city" HUD palette. Always dark: the HUD is the game's look, not a system theme. */
export const HUD = {
  bg: '#0B0D12',
  panel: '#151924',
  panelEdge: '#252B3A',
  text: '#F2F4F8',
  muted: '#8B93A7',
  health: '#3DDC84',
  money: '#F5C542',
  skills: '#4FA3FF',
  reputation: '#C77DFF',
  heat: '#FF4D5E',
  xp: '#FF8A3D',
} as const;

export type StatKey = 'health' | 'money' | 'skills' | 'reputation';

export const STAT_LABELS: Record<StatKey, string> = {
  health: 'Health',
  money: 'Money',
  skills: 'Skills',
  reputation: 'Reputation',
};

export const SUB_LABELS: Record<string, string> = {
  activity: 'Activity',
  sleep: 'Sleep',
  cardio: 'Cardio',
  body: 'Body',
  fuel: 'Fuel',
  savings: 'Savings rate',
  safetyNet: 'Safety net',
  debt: 'Debt load',
  budget: 'Budget',
  netWorth: 'Net worth trend',
  mastery: 'Mastery',
  practice: 'Practice',
  reliability: 'Reliability',
  crew: 'Crew',
  standing: 'Standing',
  heat: 'Heat',
};
