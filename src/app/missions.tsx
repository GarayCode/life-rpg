import { View } from 'react-native';

import { useGame } from '@/data/store';
import { dailyBoard } from '@/game/missions';
import { HUD, STAT_LABELS } from '@/hud/palette';
import { Button, Panel, Screen, T } from '@/hud/ui';

export default function MissionsScreen() {
  const { state, stats, today, dispatch } = useGame();
  const board = dailyBoard(today, {
    health: stats.health.score,
    money: stats.money.score,
    skills: stats.skills.score,
    reputation: stats.reputation.score,
  });
  const todays = state.missions.filter((m) => m.acceptedOn === today);
  const history = state.missions.filter((m) => m.acceptedOn !== today).slice(-10).reverse();

  return (
    <Screen>
      <Panel title="Today's hustles">
        <T muted size={13}>Picked for your weakest stat. Finish them before midnight.</T>
        {board.map((m) => {
          const taken = todays.find((x) => x.id === m.id);
          return (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: HUD[m.stat] }} />
              <View style={{ flex: 1 }}>
                <T bold>{m.title}</T>
                <T muted size={12}>
                  {STAT_LABELS[m.stat]} · {m.xp} XP
                </T>
              </View>
              {!taken ? (
                <Button small label="Accept" onPress={() => dispatch({ type: 'acceptMission', date: today, mission: m })} />
              ) : taken.status === 'active' ? (
                <Button small color={HUD.health} label="Done" onPress={() => dispatch({ type: 'completeMission', date: today, id: m.id })} />
              ) : (
                <T color={HUD.health} bold>
                  Complete
                </T>
              )}
            </View>
          );
        })}
      </Panel>

      <Panel title="History">
        {history.length === 0 ? <T muted size={13}>Nothing yet.</T> : null}
        {history.map((m) => (
          <View key={`${m.id}@${m.acceptedOn}`} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T size={13}>
              {m.acceptedOn} · {m.title}
            </T>
            <T size={13} color={m.status === 'completed' ? HUD.health : HUD.heat}>
              {m.status}
            </T>
          </View>
        ))}
      </Panel>
    </Screen>
  );
}
