import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { useGame } from '@/data/store';
import { HUD } from '@/hud/palette';
import { Button, Card, Panel, T } from '@/hud/ui';
import { mapItems } from '@/map/items';

import { useWeather } from './use-weather';
import { describe, RAIN_LIKELY, weatherTip } from './weather';

/** HUD card: current weather, today's high and low, chance of rain, and a tip for Today's Stops. */
export function WeatherCard() {
  const { state, today } = useGame();
  const w = useWeather(state.homeAddress);
  const stopsLeft = useMemo(() => mapItems(state, today).filter((i) => !i.done).length, [state, today]);
  const f = w.forecast;

  if (!f) {
    return (
      <Panel title="Weather">
      <Card>
        <T muted size={13}>
          {w.loading
            ? 'Checking the sky…'
            : (w.error ?? 'Share your location, or add your home on the Account tab, to see the weather.')}
        </T>
        {w.useMyLocation && !w.loading ? <Button small label="Use my location" color={HUD.text} onPress={w.useMyLocation} /> : null}
      </Card>
      </Panel>
    );
  }

  const { label, icon } = describe(f.code, f.isDay);
  return (
    <Panel title="Weather">
      <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityLabel={`${label}, ${f.temp} degrees`}>
        <Text style={{ fontSize: 40 }}>{icon}</Text>
        <View style={{ flex: 1 }}>
          <T size={30} bold>{f.temp}°</T>
          <T muted size={13}>{label}</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <T size={13}>
            H {f.high}° · L {f.low}°
          </T>
          <T size={13} bold color={f.rainChance >= RAIN_LIKELY ? HUD.skills : HUD.muted}>
            💧 {f.rainChance}% rain
          </T>
        </View>
      </View>
      <T size={13} color={HUD.header}>{weatherTip(f, stopsLeft)}</T>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T muted size={11}>{w.source === 'here' ? 'At your location' : 'At home'} · Open-Meteo</T>
        {w.useMyLocation ? <Button small label="Use my location" color={HUD.text} onPress={w.useMyLocation} /> : null}
      </View>
    </Card>
      </Panel>
  );
}
