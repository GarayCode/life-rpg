import { GOALS_FLAGS } from '@/goals/flags';
import { FinancePanel, GoalsPanel, HabitsPanel, ReviewPanel } from '@/goals/components';
import { useMoneyFeed } from '@/goals/store';
import { Screen, SECTION_GAP } from '@/hud/ui';

export default function GoalsScreen() {
  useMoneyFeed();
  return (
    <Screen gap={SECTION_GAP}>
      {GOALS_FLAGS.goals ? <GoalsPanel /> : null}
      {GOALS_FLAGS.habits ? <HabitsPanel /> : null}
      {GOALS_FLAGS.finance ? <FinancePanel /> : null}
      {GOALS_FLAGS.reviews ? <ReviewPanel /> : null}
    </Screen>
  );
}
