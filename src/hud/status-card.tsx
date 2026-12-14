import { useMemo, useState } from 'react';
import { Image, Platform, Pressable, Text, View, type ViewStyle } from 'react-native';

import { useGame } from '@/data/store';
import { rankLevel, xpForRank } from '@/engine/rank';
import { mapItems } from '@/map/items';
import { useWeather } from '@/weather/use-weather';
import { describe, weatherParts, type WeatherTone } from '@/weather/weather';

import { HEADER_FONT, HUD } from './palette';
import { Button, T } from './ui';

const PINK_GRADIENT = `linear-gradient(160deg, ${HUD.pink} 0%, #B3125F 100%)`;
/** The same pink gradient without the slanted edge, for the XP bar fill. */
const pinkFill: ViewStyle = {
  backgroundColor: HUD.pink,
  ...(Platform.OS === 'web' ? ({ backgroundImage: PINK_GRADIENT } as object) : ({ experimental_backgroundImage: PINK_GRADIENT } as object)),
};
/** Hot pink gradient: CSS on web, the experimental gradient style on native, solid pink where neither works. */
const pinkBlock: ViewStyle = {
  backgroundColor: HUD.pink,
  ...(Platform.OS === 'web'
    ? ({ backgroundImage: PINK_GRADIENT, clipPath: 'polygon(0 0, 100% 0, 86% 100%, 0 100%)' } as object)
    : ({ experimental_backgroundImage: PINK_GRADIENT } as object)),
};

const BANNER = require('@/assets/images/status-banner.jpg');
/** Shown on the banner. The app has no player name setting yet. */
const PLAYER_NAME = 'SAM';
/** Banner frame: plain edge, rounded at the top only, so it joins the status card below. */
const BANNER_FRAME: ViewStyle = {
  borderColor: HUD.panelEdge,
  borderWidth: 1,
  borderBottomWidth: 0,
  borderTopLeftRadius: 4,
  borderTopRightRadius: 4,
  overflow: 'hidden',
};
/** Darkens the bottom of the banner so the name reads. */
const gradientFade = (
  Platform.OS === 'web'
    ? { backgroundImage: 'linear-gradient(transparent, rgba(11,13,18,0.85))' }
    : { experimental_backgroundImage: 'linear-gradient(transparent, rgba(11,13,18,0.85))' }
) as object;

/** Headline colour by weather: blue for rain, orange for heat, light blue for freezing, and so on. */
const TONE_COLOR: Record<WeatherTone, string> = {
  storm: HUD.reputation,
  wet: HUD.skills,
  snow: '#E6F4FF',
  hot: HUD.heat,
  freezing: '#9FE3FF',
  fog: HUD.muted,
  dry: HUD.header,
};

const anton = (size: number, color: string = HUD.text) => ({
  fontFamily: HEADER_FONT,
  fontSize: size,
  lineHeight: Math.round(size * 1.15),
  color,
  letterSpacing: 0.5,
});
const cash = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** One section for Rank, Weather and Cash: a pink level block on the left, weather and cash on the right, and a ticker below. */
export function StatusCard() {
  const { state, stats, today, dispatch } = useGame();
  const w = useWeather(state.homeAddress);
  const [cardHeight, setCardHeight] = useState<number | null>(null);
  const stopsLeft = useMemo(() => mapItems(state, today).filter((i) => !i.done).length, [state, today]);
  const level = rankLevel(state.totalXp);
  const toNext = xpForRank(level + 1) - state.totalXp;
  const netWorth = state.money.netWorth?.at(-1)?.value;
  const f = w.forecast;
  const sky = f ? describe(f.code, f.isDay) : null;
  const parts = f ? weatherParts(f, stopsLeft) : null;

  const ticker = [
    parts?.advice ? parts.advice.replace(/\.$/, '') : null,
    stopsLeft ? `${stopsLeft} stop${stopsLeft === 1 ? '' : 's'} left` : null,
  ].filter(Boolean);
  const progress = Math.max(0, Math.min(1, stats.rankProgress));
  const xpLine = `${toNext.toLocaleString('en-US')} XP to Level ${level + 1}${stats.heat ? ` · XP cut ${stats.heat * 10}%` : ''}`;

  return (
    <View>
      <View style={[BANNER_FRAME, { height: cardHeight ?? 176 }]}>
        <Image source={BANNER} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Your banner" />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 60, ...gradientFade }} />
        <Text style={[anton(26), { position: 'absolute', left: 12, bottom: 8, textShadowColor: '#000', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 } }]}>
          {PLAYER_NAME}
        </Text>
      </View>
      <View
        onLayout={(e) => setCardHeight(Math.round(e.nativeEvent.layout.height))}
        style={{
          backgroundColor: HUD.bg,
          borderColor: HUD.panelEdge,
          borderWidth: 1,
          borderTopColor: HUD.pink,
          borderTopWidth: 3,
          borderBottomLeftRadius: 4,
          borderBottomRightRadius: 4,
          overflow: 'hidden',
        }}>
        <View style={{ flexDirection: 'row' }}>
          <View
            style={[pinkBlock, { width: 110, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingRight: 10 }]}
            accessibilityLabel={`Level ${level}, ${state.totalXp} XP`}>
            <Text style={anton(14, HUD.bg)}>LEVEL</Text>
            <Text style={anton(56, HUD.bg)}>{level}</Text>
            <Text style={{ color: HUD.bg, fontSize: 12, fontWeight: '700' }}>{state.totalXp.toLocaleString('en-US')} XP</Text>
            <View style={{ width: 70, height: 5, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 3, marginTop: 6 }}>
              <View
                style={{ width: `${Math.max(0, Math.min(1, stats.rankProgress)) * 100}%`, height: 5, backgroundColor: HUD.bg, borderRadius: 3 }}
              />
            </View>
          </View>

          <View style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12, gap: 8 }}>
            {f && sky ? (
              <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                accessibilityLabel={`${sky.label}, ${f.temp} degrees`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 24 }}>{sky.icon}</Text>
                  <Text style={anton(26)}>{f.temp}°</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T size={13}>
                    {f.high}° / {f.low}°{'  '}
                    <Text style={{ color: HUD.skills, fontWeight: '700' }}>💧 {f.rainChance}%</Text>
                  </T>
                  <T size={13} bold color={parts ? TONE_COLOR[parts.tone] : HUD.header}>
                    {parts?.headline.toUpperCase()}
                  </T>
                </View>
              </View>
            ) : (
              <View style={{ gap: 6 }}>
                <T muted size={12}>
                  {w.loading ? 'Checking the sky…' : (w.error ?? 'Share your location or add your home for weather.')}
                </T>
                {w.useMyLocation && !w.loading ? <Button small label="Use my location" color={HUD.text} onPress={w.useMyLocation} /> : null}
              </View>
            )}

            <Pressable
              onPress={() => dispatch({ type: 'toggleCash' })}
              accessibilityRole="button"
              accessibilityHint="Shows or hides your balances"
              style={{ borderTopColor: HUD.panelEdge, borderTopWidth: 1, paddingTop: 8, flexDirection: 'row', justifyContent: 'space-between' }}>
              <View>
                <T muted size={12}>ON HAND</T>
                <Text style={anton(24, HUD.money)}>
                  {state.cashHidden ? '••••' : state.money.liquidCash !== undefined ? cash(state.money.liquidCash) : '—'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <T muted size={12}>NET</T>
                <Text style={anton(17)}>{state.cashHidden ? '••••' : netWorth !== undefined ? cash(netWorth) : '—'}</Text>
              </View>
            </Pressable>

            <Text style={{ fontSize: 14, letterSpacing: 2, textAlign: 'right' }} accessibilityLabel={`Heat ${stats.heat} of 5`}>
              {Array.from({ length: 5 }, (_, i) => (
                <Text key={i} style={{ color: i < stats.heat ? HUD.heat : HUD.panelEdge }}>
                  ★
                </Text>
              ))}
            </Text>
          </View>
        </View>

        <View
          style={{ height: 34, backgroundColor: '#2A0F1E', borderTopColor: HUD.panelEdge, borderTopWidth: 1, justifyContent: 'center' }}
          accessibilityLabel={`${xpLine}, ${Math.round(progress * 100)}% of the way`}>
          <View style={[pinkFill, { position: 'absolute', left: 0, top: 0, bottom: 0, width: `${progress * 100}%` }]} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12 }}>
            {/* Dark text reads on the pink fill; light text once the fill is too short to sit under it. */}
            <Text numberOfLines={1} style={{ flex: 1, color: progress >= 0.5 ? HUD.bg : HUD.text, fontSize: 13, fontWeight: '700' }}>
              ▸ {xpLine.toUpperCase()}
            </Text>
            <Text style={{ color: HUD.text, fontSize: 13, fontWeight: '700' }}>{Math.round(progress * 100)}%</Text>
          </View>
        </View>

        {ticker.length ? (
          <View style={{ backgroundColor: '#000', borderTopColor: HUD.panelEdge, borderTopWidth: 1, paddingVertical: 8, paddingHorizontal: 12 }}>
            <Text numberOfLines={2} style={{ color: HUD.header, fontSize: 13, fontWeight: '500' }}>
              ▸ {ticker.join('  ·  ').toUpperCase()}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
