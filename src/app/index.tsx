import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AssistantPanel } from '@/assistant/components';
import { assistantOn } from '@/assistant/flags';
import { DAILY_GOAL_XP } from '@/data/daily';
import { useGame } from '@/data/store';
import { QuickAddPanel } from '@/todo/components';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { StatIcon } from '@/hud/stat-icon';
import { Bar, Card, CardTitle, Panel, Screen, SECTION_GAP, SectionIntro, T } from '@/hud/ui';
import { StatusCard } from '@/hud/status-card';

const STATS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

export default function HudScreen() {
  const { state, stats, daily } = useGame();
  const [open, setOpen] = useState<StatKey | null>(null);

  return (
    <Screen gap={SECTION_GAP}>
      <StatusCard />

      <QuickAddPanel />

      {assistantOn() ? <AssistantPanel /> : null}

      <Panel title="Today's stats">
        <SectionIntro>{`Goal is ${DAILY_GOAL_XP} XP per stat. Resets at midnight. Tap a stat to see today's missions.`}</SectionIntro>
        {STATS.map((key) => {
          const { xp, goal, missions } = daily[key];
          const color = HUD[key];
          const expanded = open === key;
          const done = xp >= goal;
          return (
            <Pressable
              key={key}
              onPress={() => setOpen(expanded ? null : key)}
              accessibilityRole="button"
              accessibilityLabel={`${STAT_LABELS[key]}: ${xp} of ${goal} XP today`}>
              <Card gap={8} noAccent>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <StatIcon stat={key} />
                  <View style={{ flex: 1 }}>
                    <CardTitle>{STAT_LABELS[key]}</CardTitle>
                  </View>
                  <T bold>
                    {xp} / {goal} XP{done ? <Text style={{ color: HUD.success }}> ✓</Text> : null}
                  </T>
                </View>
                <Bar value={xp / goal} color={color} />
                {expanded ? (
                  <View style={{ gap: 6, paddingLeft: 4, paddingTop: 2 }}>
                    {missions.length === 0 ? <T muted variant="label">No {STAT_LABELS[key]} missions done yet today.</T> : null}
                    {missions.map((m, i) => (
                      <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <T variant="label">{m.title}</T>
                        </View>
                        <T variant="label" color={HUD.pink}>
                          +{m.xp}
                        </T>
                      </View>
                    ))}
                    {state.statXp[key] ? (
                      <T muted variant="caption">{state.statXp[key].toLocaleString('en-US')} XP lifetime</T>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            </Pressable>
          );
        })}
        {daily.storyBonus ? (
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <CardTitle>My Story bonus</CardTitle>
              <T bold color={HUD.pink}>
                +{daily.storyBonus} XP
              </T>
            </View>
          </Card>
        ) : null}
      </Panel>
    </Screen>
  );
}
