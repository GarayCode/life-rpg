import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useGame } from '@/data/store';
import { HUD, STAT_LABELS, SUB_LABELS, type StatKey } from '@/hud/palette';
import { StatusCard } from '@/hud/status-card';
import { Bar, Panel, Screen, T } from '@/hud/ui';

const STATS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

export default function HudScreen() {
  const { stats } = useGame();
  const [open, setOpen] = useState<StatKey | null>(null);

  return (
    <Screen>
      <StatusCard />

      <Panel title="Stats">
        {STATS.map((key) => {
          const { score, subs } = stats[key];
          const color = HUD[key];
          const expanded = open === key;
          return (
            <Pressable
              key={key}
              onPress={() => setOpen(expanded ? null : key)}
              accessibilityRole="button"
              style={{ gap: 6, paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T bold>{STAT_LABELS[key]}</T>
                <T bold color={color}>{score === null ? 'No data' : score}</T>
              </View>
              <Bar value={(score ?? 0) / 100} color={color} />
              {expanded ? (
                <View style={{ gap: 6, paddingLeft: 8, paddingTop: 4 }}>
                  {subs.length === 0 ? <T muted size={13}>Log something to start this stat.</T> : null}
                  {subs.map((s) => (
                    <View key={s.key} style={{ gap: 3 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <T muted size={13}>
                          {SUB_LABELS[s.key] ?? s.key} · weight {Math.round(s.weight * 100)}%
                        </T>
                        <T size={13}>{s.value === null ? 'no data' : Math.round(s.value * 100)}</T>
                      </View>
                      <Bar value={s.value ?? 0} color={color} height={4} />
                    </View>
                  ))}
                </View>
              ) : null}
            </Pressable>
          );
        })}
        <T muted size={12}>Tap a stat to see what moved it.</T>
      </Panel>
    </Screen>
  );
}
