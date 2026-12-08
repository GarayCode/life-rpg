import { Image } from 'react-native';

import type { StatKey } from './palette';

const ICONS: Record<StatKey, number> = {
  health: require('@/assets/images/stats/health.png'),
  money: require('@/assets/images/stats/money.png'),
  skills: require('@/assets/images/stats/skills.png'),
  reputation: require('@/assets/images/stats/reputation.png'),
};

/** Tinted rounded-square stat icon (heart, banknote, bolt, star) in the stat's colour. */
export function StatIcon({ stat, size = 36 }: { stat: StatKey; size?: number }) {
  return <Image source={ICONS[stat]} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />;
}
