/**
 * Goals tab is removed from the app for now (its route src/app/goals.tsx is gone); this module is kept unused so it can come back.
 * On/off switches for the Goals tab. Set one to `false` to hide that section.
 * All four off hides the Goals tab's content (the tab itself stays until its route is removed).
 * To remove the feature entirely, revert the Goals commit: see the PR description.
 */
export const GOALS_FLAGS = {
  /** Measurable goals with progress bars; each can create a Story (milestone chapters) and a routine mission. */
  goals: true,
  /** Daily habits (sleep, workouts, steps, water, drinks, spending, or your own) that feed stats and pay XP. */
  habits: true,
  /** Budgets, expenses and savings goals that feed the Money stat. */
  finance: true,
  /** Weekly and monthly review with trends per stat. */
  reviews: true,
} as const;
