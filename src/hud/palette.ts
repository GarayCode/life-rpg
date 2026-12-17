/** Original "night city" HUD palette. Always dark: the HUD is the game's look, not a system theme. */
export const HUD = {
  bg: '#0B0D12',
  panel: '#151924',
  panelEdge: '#252B3A',
  text: '#F2F4F8',
  muted: '#8B93A7',
  health: '#E03C3C',
  money: '#2EE86B',
  skills: '#4FA3FF',
  reputation: '#C77DFF',
  heat: '#FF6B00',
  /** Done / complete states, kept apart from stat colours. */
  success: '#3DDC84',
  xp: '#FF8A3D',
  /** Create buttons: + Add Hustle, + Add Mission. */
  pink: '#FF2D95',
  /** Section header text. */
  header: '#FFDF80',
  /** Accept and Done buttons. */
  action: '#E6FFA3',
  /** Done? on a calendar hustle whose time has passed. */
  overdue: '#FF3B3B',
} as const;

/** Section headers: Anton (Google Fonts, SIL Open Font License). */
export const HEADER_FONT = 'Anton_400Regular';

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
