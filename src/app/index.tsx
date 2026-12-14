import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DAILY_GOAL_XP } from '@/data/daily';
import { useGame } from '@/data/store';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { Bar, Panel, Screen, T } from '@/hud/ui';
import { TYPE } from '@/hud/type';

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
            <T muted variant="caption">RANK</T>
            <T variant="display" bold>{stats.rank}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }} accessibilityLabel={`Heat ${stats.heat} of 5`}>
            <T muted variant="caption">HEAT</T>
            <Text style={{ ...TYPE.value, letterSpacing: 2 }}>
              {Array.from({ length: 5 }, (_, i) => (
                <Text key={i} style={{ color: i < stats.heat ? HUD.heat : HUD.panelEdge }}>★</Text>
              ))}
            </Text>
          </View>
        </View>
        <Bar value={stats.rankProgress} color={HUD.xp} height={6} />
        <T muted variant="caption">
          {state.totalXp.toLocaleString('en-US')} XP lifetime{stats.heat ? ` · XP cut ${stats.heat * 10}% by Heat` : ''}
        </T>
      </Panel>

      <Pressable onPress={() => dispatch({ type: 'toggleCash' })} accessibilityRole="button" accessibilityHint="Shows or hides your balances">
        <Panel>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View>
              <T muted variant="caption">CASH</T>
              <T variant="value" bold color={HUD.money}>
                {state.cashHidden ? '••••' : state.money.liquidCash !== undefined ? formatCash(state.money.liquidCash) : '—'}
              </T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T muted variant="caption">NET WORTH</T>
              <T variant="value" bold>{state.cashHidden ? '••••' : netWorth !== undefined ? formatCash(netWorth) : '—'}</T>
            </View>
          </View>
          <T muted variant="caption">Tap to {state.cashHidden ? 'show' : 'hide'}</T>
        </Panel>
      </Pressable>

      <Panel title="Today's Stats" big>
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
                  {missions.length === 0 ? <T muted variant="label">No {STAT_LABELS[key]} missions done yet today.</T> : null}
                  {missions.map((m, i) => (
                    <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <T muted variant="label">{m.title}</T>
                      </View>
                      <T variant="label">+{m.xp}</T>
                    </View>
                  ))}
                  {state.statXp[key] ? (
                    <T muted variant="caption">{state.statXp[key].toLocaleString('en-US')} XP lifetime</T>
                  ) : null}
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
        <T muted variant="caption">{`Goal is ${DAILY_GOAL_XP} XP per stat. Resets at midnight. Tap a stat to see today's missions.`}</T>
      </Panel>
    </Screen>
  );
}
