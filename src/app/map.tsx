import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { useGame } from '@/data/store';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { Button, Field, Panel, Screen, T, styles } from '@/hud/ui';
import { formatTime } from '@/integrations/google-calendar';
import { CityMap } from '@/map/city-map';
import type { PlacedItem } from '@/map/city-map.types';
import { createGeocoder, type LatLng } from '@/map/geocode';
import { mapItems } from '@/map/items';

const geocoder = createGeocoder();
const STATS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

export default function MapScreen() {
  const { state, today, dispatch } = useGame();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const items = useMemo(() => mapItems(state, today), [state, today]);
  const [coords, setCoords] = useState<Record<string, LatLng | null>>({});
  const [me, setMe] = useState<LatLng | null>(null);
  const [meError, setMeError] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    for (const item of items) {
      if (item.location in coords) continue;
      geocoder
        .geocode(item.location)
        .then((at) => live && setCoords((c) => ({ ...c, [item.location]: at })))
        .catch(() => live && setCoords((c) => ({ ...c, [item.location]: null })));
    }
    return () => {
      live = false;
    };
  }, [items, coords]);

  const placed: PlacedItem[] = useMemo(
    () => items.flatMap((i) => (coords[i.location] ? [{ ...i, at: coords[i.location] as LatLng }] : [])),
    [items, coords],
  );

  const locateMe = () => {
    if (Platform.OS !== 'web' || !navigator.geolocation) return setMeError('Location is not available here.');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setMe({ lat: p.coords.latitude, lng: p.coords.longitude });
        setMeError(null);
      },
      () => setMeError('Location permission was denied.'),
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  };

  return (
    <Screen>
      <Panel title="Map">
        <CityMap items={placed} me={me} focusId={focusId} />
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <View style={[styles.row, { gap: 12 }]}>
            {STATS.map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: HUD[k] }} />
                <T muted size={12}>
                  {STAT_LABELS[k]}
                </T>
              </View>
            ))}
          </View>
          <Button small label="Show my location" color={HUD.text} onPress={locateMe} />
        </View>
        {meError ? (
          <T size={12} color={HUD.heat}>
            {meError}
          </T>
        ) : null}
      </Panel>

      <Panel title="Today's stops">
        {items.length === 0 ? (
          <T muted size={13}>
            Nothing to map yet. Calendar appointments with a location, and hustles you add with an address, show up here.
          </T>
        ) : null}
        {items.map((i) => {
          const at = coords[i.location];
          return (
            <View key={i.id} style={{ gap: 6 }}>
              <Pressable
                onPress={() => at && setFocusId(i.id)}
                accessibilityRole="button"
                style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 4 }}>
                <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: HUD[i.stat] }} />
                <View style={{ flex: 1 }}>
                  <T bold muted={i.done}>
                    {i.title}
                  </T>
                  <T muted size={12}>
                    {i.startsAt ? `${formatTime(i.startsAt)} · ` : ''}
                    {i.location}
                  </T>
                </View>
                <T size={12} color={at ? HUD.success : at === null ? HUD.heat : HUD.muted}>
                  {at ? 'On map' : at === null ? 'Not found' : 'Finding…'}
                </T>
                {at === null || i.location !== i.original ? (
                  <Button
                    small
                    label="Edit"
                    color={HUD.muted}
                    onPress={() => {
                      setEditing(i.id);
                      setDraft(i.location);
                    }}
                  />
                ) : null}
              </Pressable>
              {editing === i.id ? (
                <View style={styles.row}>
                  <Field label="Address to look up" value={draft} onChangeText={setDraft} />
                  <Button
                    small
                    label="Save"
                    color={HUD.pink}
                    onPress={() => {
                      dispatch({ type: 'fixLocation', original: i.original, address: draft });
                      setEditing(null);
                    }}
                  />
                  <Button small label="Cancel" color={HUD.muted} onPress={() => setEditing(null)} />
                </View>
              ) : null}
            </View>
          );
        })}
        <T muted size={11}>Map data © OpenStreetMap contributors. Addresses are looked up with OpenStreetMap Nominatim.</T>
      </Panel>
    </Screen>
  );
}
