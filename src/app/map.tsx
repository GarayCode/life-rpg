import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { useGame } from '@/data/store';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { Button, Field, Panel, Screen, T, styles } from '@/hud/ui';
import { formatTime } from '@/integrations/google-calendar';
import { CityMap } from '@/map/city-map';
import type { PlacedItem } from '@/map/city-map.types';
import { createGeocoder, type LatLng } from '@/map/geocode';
import { mapItems } from '@/map/items';
import { googleMapsRoute } from '@/map/routes';
import { useRoute } from '@/map/use-route';

const geocoder = createGeocoder();
const STATS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

export default function MapScreen() {
  const { state, today, dispatch } = useGame();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const items = useMemo(() => mapItems(state, today), [state, today]);
  const [coords, setCoords] = useState<Record<string, LatLng | null>>({});
  const [me, setMe] = useState<(LatLng & { heading?: number }) | null>(null);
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
  const [home, setHome] = useState<LatLng | null>(null);
  useEffect(() => {
    let live = true;
    if (!state.homeAddress) return setHome(null);
    geocoder
      .geocode(state.homeAddress)
      .then((at) => live && setHome(at))
      .catch(() => live && setHome(null));
    return () => {
      live = false;
    };
  }, [state.homeAddress]);
  // The route starts from where you are; if you haven't shared your location, from home.
  const start = me ?? home;
  const route = useRoute(placed, start);
  const numbered: PlacedItem[] = useMemo(() => {
    const no = new Map(route.plan?.order.map((id, n) => [id, n + 1]) ?? []);
    return placed.map((p) => (no.has(p.id) ? { ...p, stopNo: no.get(p.id) } : p));
  }, [placed, route.plan]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed]);

  /** Today's remaining stops in the planned order (or time order until the plan is ready), as a Google Maps route. */
  const hasStops = placed.some((p) => !p.done);
  const openInGoogleMaps = () => {
    const ids = route.plan?.order ?? placed.filter((p) => !p.done).map((p) => p.id);
    const addrs = ids.map((id) => byId.get(id)?.location).filter((a): a is string => !!a);
    if (addrs.length) Linking.openURL(googleMapsRoute(addrs, start ?? undefined));
  };

  const locateMe = () => {
    if (Platform.OS !== 'web' || !navigator.geolocation) return setMeError('Location is not available here.');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const { latitude: lat, longitude: lng, heading } = p.coords;
        setMe(heading !== null && Number.isFinite(heading) ? { lat, lng, heading } : { lat, lng });
        setMeError(null);
      },
      () => setMeError('Location permission was denied.'),
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  };

  return (
    <Screen>
      <Panel title={`Today's map: ${new Date(`${today}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`}>
        <CityMap items={numbered} me={me} home={home} focusId={focusId} routeLine={route.line} />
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
          {/* One row that shrinks to fit a phone: labels wrap inside the buttons instead of running off the edge. */}
          <View style={{ flexDirection: 'row', gap: 8, flexShrink: 1, maxWidth: '100%' }}>
            <View style={{ flexShrink: 1 }}>
              <Button small label="Show my location" color={HUD.text} onPress={locateMe} />
            </View>
            {/* Always shown so it's easy to find; greyed out until today has a stop left on the map. */}
            <View style={{ flexShrink: 1 }}>
              <Button
                small
                label="Route in Google Maps"
                color={hasStops ? HUD.pink : HUD.muted}
                filled={hasStops}
                onPress={hasStops ? openInGoogleMaps : () => setMeError('No stops left on today’s map to route.')}
              />
            </View>
          </View>
        </View>
        {meError ? (
          <T size={12} color={HUD.heat}>
            {meError}
          </T>
        ) : null}
      </Panel>

      {route.plan && route.plan.order.length ? (
        <Panel title="Best route">
          <T muted size={12}>
            Appointments keep their times; flexible stops go where they add the least driving. Drive times use typical road speeds, not
            live traffic.
          </T>
          <T muted size={12}>
            {me
              ? 'Starting from your current location.'
              : home
                ? 'Starting from home. Tap "Show my location" to start from where you are.'
                : 'Tap "Show my location", or add your home on the Account tab, to plan from a starting point.'}
          </T>
          {route.plan.order.map((id, n) => {
            const stop = byId.get(id);
            const leg = route.plan?.legs[n];
            if (!stop) return null;
            const mins = leg ? Math.round(leg.driveSec / 60) : 0;
            const miles = leg ? (leg.meters / 1609.34).toFixed(1) : '0';
            return (
              <Pressable key={id} onPress={() => setFocusId(id)} accessibilityRole="button" style={{ flexDirection: 'row', gap: 10, paddingVertical: 4 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: HUD[stop.stat], alignItems: 'center', justifyContent: 'center' }}>
                  <T bold size={13} color={HUD.bg}>
                    {n + 1}
                  </T>
                </View>
                <View style={{ flex: 1 }}>
                  <T bold>
                    {stop.title}
                    {stop.startsAt ? ` · ${formatTime(stop.startsAt)}` : ''}
                  </T>
                  {leg && leg.driveSec > 0 ? (
                    <T muted size={12}>
                      Leave by {formatTime(new Date(leg.leaveBy).toISOString())} · {mins} min · {miles} mi
                    </T>
                  ) : (
                    <T muted size={12}>
                      First stop
                    </T>
                  )}
                  {leg && leg.lateBySec > 0 ? (
                    <T size={12} color={HUD.heat}>
                      Running late by {Math.ceil(leg.lateBySec / 60)} min
                    </T>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
          <Button
            label="Start in Google Maps"
            color={HUD.pink}
            onPress={openInGoogleMaps}
          />
        </Panel>
      ) : null}
      {route.loading ? <T muted size={12}>Planning route…</T> : null}
      {route.error ? (
        <T size={12} color={HUD.heat}>
          Couldn't plan the route ({route.error}).
        </T>
      ) : null}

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
      </Panel>
    </Screen>
  );
}
