import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DAILY_GOAL_XP } from '@/data/daily';
import { useGame } from '@/data/store';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { Bar, Panel, Screen, styles, T } from '@/hud/ui';

const STATS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

function formatCash(n: number) {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export default function HudScreen() {
  const { state, stats, daily, dispatch } = useGame();
  const [open, setOpen] = useState<StatKey | null>(null);
  const netWorth = state.money.netWorth?.at(-1)?.value;

  return (
    <Screen>
      <Panel>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <T muted size={12}>RANK</T>
            <T size={34} bold>{stats.rank}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }} accessibilityLabel={`Heat ${stats.heat} of 5`}>
            <T muted size={12}>HEAT</T>
            <Text style={{ fontSize: 22, letterSpacing: 2 }}>
              {Array.from({ length: 5 }, (_, i) => (
                <Text key={i} style={{ color: i < stats.heat ? HUD.heat : HUD.panelEdge }}>★</Text>
              ))}
            </Text>
          </View>
        </View>
        <Bar value={stats.rankProgress} color={HUD.xp} height={6} />
        <T muted size={12}>
          {state.totalXp.toLocaleString('en-US')} XP lifetime{stats.heat ? ` · XP cut ${stats.heat * 10}% by Heat` : ''}
        </T>
      </Panel>

      <Pressable onPress={() => dispatch({ type: 'toggleCash' })} accessibilityRole="button" accessibilityHint="Shows or hides your balances">
        <Panel>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View>
              <T muted size={12}>CASH</T>
              <T size={22} bold color={HUD.money}>
                {state.cashHidden ? '••••' : state.money.liquidCash !== undefined ? formatCash(state.money.liquidCash) : '—'}
              </T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T muted size={12}>NET WORTH</T>
              <T size={22} bold>{state.cashHidden ? '••••' : netWorth !== undefined ? formatCash(netWorth) : '—'}</T>
            </View>
          </View>
          <T muted size={12}>Tap to {state.cashHidden ? 'show' : 'hide'}</T>
        </Panel>
      </Pressable>

      <Panel>
        {/* Same header size as TODAY'S MISSIONS. */}
        <Text style={[styles.panelTitle, { fontSize: 27, lineHeight: 34 }]}>{"TODAY'S STATS"}</Text>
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
              accessibilityLabel={`${STAT_LABELS[key]}: ${xp} of ${goal} XP today`}
              style={{ gap: 6, paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T bold>{STAT_LABELS[key]}</T>
                <T bold>
                  {xp} / {goal} XP{done ? <Text style={{ color: HUD.success }}> ✓</Text> : null}
                </T>
              </View>
              <Bar value={xp / goal} color={color} />
              {expanded ? (
                <View style={{ gap: 6, paddingLeft: 8, paddingTop: 4 }}>
                  {missions.length === 0 ? <T muted size={13}>No {STAT_LABELS[key]} missions done yet today.</T> : null}
                  {missions.map((m, i) => (
                    <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <T muted size={13}>{m.title}</T>
                      </View>
                      <T size={13}>+{m.xp}</T>
                    </View>
                  ))}
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {daily.storyBonus ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T bold>My Story bonus</T>
            <T bold color={HUD.xp}>+{daily.storyBonus} XP</T>
          </View>
        ) : null}
        <T muted size={12}>{`Goal is ${DAILY_GOAL_XP} XP per stat. Resets at midnight. Tap a stat to see today's missions.`}</T>
      </Panel>
    </Screen>
  );
}
