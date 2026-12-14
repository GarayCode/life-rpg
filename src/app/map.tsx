import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { useGame } from '@/data/store';
import { HUD, STAT_LABELS, type StatKey } from '@/hud/palette';
import { StatIcon } from '@/hud/stat-icon';
import { Button, Card, CardTitle, Field, Panel, Screen, SECTION_GAP, SectionIntro, SectionSubtitle, T, TextAction, styles } from '@/hud/ui';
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

  const [places, setPlaces] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    for (const item of items) {
      const at = coords[item.location];
      if (!at || item.location in places) continue;
      geocoder
        .placeName(item.location)
        .then((name) => live && setPlaces((p) => ({ ...p, [item.location]: name })))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [items, coords, places]);

  const placed: PlacedItem[] = useMemo(
    () =>
      items.flatMap((i) => (coords[i.location] ? [{ ...i, at: coords[i.location] as LatLng, place: places[i.location] }] : [])),
    [items, coords, places],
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
  // Stops on the best route come first, in driving order; the rest follow as listed.
  const routeIndex = useMemo(() => new Map(route.plan?.order.map((id, n) => [id, n] as const) ?? []), [route.plan]);
  const ordered = useMemo(
    () =>
      [...items].sort((a, b) => (routeIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (routeIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER)),
    [items, routeIndex],
  );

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
    <Screen gap={SECTION_GAP}>
      <Panel
        title="Today's map"
        subtitle={<SectionSubtitle>{new Date(`${today}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}</SectionSubtitle>}>
        <CityMap items={numbered} me={me} home={home} focusId={focusId} routeLine={route.line} />
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <View style={[styles.row, { gap: 12 }]}>
            {STATS.map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: HUD[k] }} />
                <T muted variant="caption">
                  {STAT_LABELS[k]}
                </T>
              </View>
            ))}
          </View>
          {/* Both buttons share one line; on a phone they shrink and their labels wrap rather than running off the edge. */}
          <View style={{ flexDirection: 'row', gap: 8, flexShrink: 1, maxWidth: '100%' }}>
            <View style={{ flexShrink: 1 }}>
              <Button small label="Show My Location" color={HUD.pink} filled onPress={locateMe} />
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
          <T variant="caption" color={HUD.heat}>
            {meError}
          </T>
        ) : null}
      </Panel>

      <Panel title="Today's stops" bare>
        <SectionIntro>
          {items.length === 0
            ? 'Nothing to map yet. Calendar appointments with a location, and hustles you add with an address, show up here.'
            : `The best route is shown by default: stops are numbered in driving order. ${
                me
                  ? 'Starting from your current location.'
                  : home
                    ? 'Starting from home. Tap "Show My Location" to start from where you are.'
                    : 'Tap "Show My Location", or add your home on the Profile tab, to plan from a starting point.'
              } Appointments keep their times; flexible stops go where they add the least driving. Tap a stop to find it on the map.`}
        </SectionIntro>
        {route.loading ? <T muted variant="caption">Planning route…</T> : null}
        {route.error ? (
          <T variant="caption" color={HUD.heat}>
            Couldn't plan the route ({route.error}).
          </T>
        ) : null}
        {ordered.map((i) => {
          const at = coords[i.location];
          const n = routeIndex.get(i.id);
          const leg = n !== undefined ? route.plan?.legs[n] : undefined;
          return (
            <Card key={i.id} gap={8} style={i.done ? { opacity: 0.6 } : null}>
              <Pressable
                onPress={() => at && setFocusId(i.id)}
                accessibilityRole="button"
                style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                {n !== undefined ? (
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: HUD[i.stat], alignItems: 'center', justifyContent: 'center' }}>
                    <T bold color={HUD.bg}>
                      {n + 1}
                    </T>
                  </View>
                ) : (
                  <StatIcon stat={i.stat} />
                )}
                <View style={{ flex: 1 }}>
                  <CardTitle>{i.title}</CardTitle>
                  {i.startsAt ? (
                    <T bold variant="label" color={HUD.header}>
                      {formatTime(i.startsAt)}
                    </T>
                  ) : null}
                  <T muted variant="caption">
                    {i.location}
                  </T>
                  {n !== undefined ? (
                    <T muted variant="caption">
                      {leg && leg.driveSec > 0
                        ? `Leave by ${formatTime(new Date(leg.leaveBy).toISOString())} · ${Math.round(leg.driveSec / 60)} min · ${(leg.meters / 1609.34).toFixed(1)} mi`
                        : 'First stop'}
                    </T>
                  ) : null}
                  {leg && leg.lateBySec > 0 ? (
                    <T variant="caption" color={HUD.heat}>
                      Running late by {Math.ceil(leg.lateBySec / 60)} min
                    </T>
                  ) : null}
                </View>
                <T bold variant="caption" color={at ? HUD.success : at === null ? HUD.heat : HUD.muted}>
                  {at ? 'ON MAP' : at === null ? 'NOT FOUND' : 'FINDING…'}
                </T>
              </Pressable>
              {(at === null || i.location !== i.original) && editing !== i.id ? (
                <View style={{ paddingLeft: 46 }}>
                  <TextAction
                    label="Edit address"
                    a11y={`Edit the address for ${i.title}`}
                    onPress={() => {
                      setEditing(i.id);
                      setDraft(i.location);
                    }}
                  />
                </View>
              ) : null}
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
            </Card>
          );
        })}
        {route.plan && route.plan.order.length ? (
          <Button
            label="Start in Google Maps"
            color={HUD.pink}
            filled
            width="70%"
            onPress={openInGoogleMaps}
          />
        ) : null}
      </Panel>
    </Screen>
  );
}
