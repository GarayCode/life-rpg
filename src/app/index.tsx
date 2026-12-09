import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useGame } from '@/data/store';
import { HUD, STAT_LABELS, SUB_LABELS, type StatKey } from '@/hud/palette';
import { Bar, Panel, Screen, T } from '@/hud/ui';
import { TYPE } from '@/hud/type';

const STATS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

function formatCash(n: number) {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export default function HudScreen() {
  const { state, stats, dispatch } = useGame();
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
                <T bold>
                  {STAT_LABELS[key]}
                  {state.statXp[key] ? ` · ${state.statXp[key].toLocaleString('en-US')} XP` : ''}
                </T>
                <T bold color={color}>{score === null ? 'No data' : score}</T>
              </View>
              <Bar value={(score ?? 0) / 100} color={color} />
              {expanded ? (
                <View style={{ gap: 6, paddingLeft: 8, paddingTop: 4 }}>
                  {subs.length === 0 ? <T muted variant="label">Log something to start this stat.</T> : null}
                  {subs.map((s) => (
                    <View key={s.key} style={{ gap: 3 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <T muted variant="label">
                          {SUB_LABELS[s.key] ?? s.key} · weight {Math.round(s.weight * 100)}%
                        </T>
                        <T variant="label">{s.value === null ? 'no data' : Math.round(s.value * 100)}</T>
                      </View>
                      <Bar value={s.value ?? 0} color={color} height={4} />
                    </View>
                  ))}
                </View>
              ) : null}
            </Pressable>
          );
        })}
        <T muted variant="caption">Tap a stat to see what moved it.</T>
      </Panel>
    </Screen>
  );
}
