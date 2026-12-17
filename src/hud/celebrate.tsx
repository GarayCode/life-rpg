import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';

import { DAILY_GOAL_XP } from '@/data/daily';
import { useGame } from '@/data/store';
import { detectCelebrations, type Celebration } from '@/game/celebrations';

import { HEADER_FONT, HUD, STAT_LABELS, type StatKey } from './palette';
import { StatIcon } from './stat-icon';
import { MAX_FONT_SCALE, TYPE } from './type';

const NATIVE = Platform.OS !== 'web';
const BANNER_MS = 2200;
const XP_GREEN = HUD.success;
const CONFETTI_COLORS = [HUD.pink, HUD.money, HUD.skills, HUD.reputation, HUD.header, HUD.action, HUD.xp];

type Item = Celebration & { id: number; dayFrom?: number; dayTo?: number };

/** Call right before dispatching a confirmed completion: the next state change is checked for payoffs. */
const CelebrateContext = createContext<() => void>(() => {});
export const useCelebrate = () => useContext(CelebrateContext);

function buzz(kind: 'light' | 'success') {
  if (!NATIVE) return;
  const p = kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  p.catch(() => {});
}

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

/** Counts from 0 up to `to` over `ms`, for the rolling "+N XP". */
function useCountUp(to: number, ms: number, delay = 0) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    let start = 0;
    const timer = setTimeout(() => {
      const tick = (t: number) => {
        if (!start) start = t;
        const k = Math.min(1, (t - start) / ms);
        setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [to, ms, delay]);
  return n;
}

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const { state, daily } = useGame();
  const prev = useRef(state);
  const prevDaily = useRef(daily);
  const armed = useRef(false);
  const nextId = useRef(1);
  const [queue, setQueue] = useState<Item[]>([]);

  useEffect(() => {
    if (armed.current && prev.current !== state) {
      armed.current = false;
      const found = detectCelebrations(prev.current, state);
      if (found.length) {
        setQueue((q) => [
          ...q,
          ...found.map((c) => ({
            ...c,
            id: nextId.current++,
            ...(c.kind === 'mission' ? { dayFrom: prevDaily.current[c.stat].xp, dayTo: daily[c.stat].xp } : {}),
          })),
        ]);
      }
    }
    prev.current = state;
    prevDaily.current = daily;
  }, [state, daily]);

  const arm = useCallback(() => {
    armed.current = true;
  }, []);
  const done = useCallback((id: number) => setQueue((q) => q.filter((x) => x.id !== id)), []);
  const current = queue[0];

  return (
    <CelebrateContext.Provider value={arm}>
      <View style={{ flex: 1 }}>
        {children}
        {current?.kind === 'mission' ? <MissionBanner key={current.id} item={current} onDone={() => done(current.id)} /> : null}
      </View>
      {current?.kind === 'story' ? <StoryTakeover key={current.id} item={current} onDone={() => done(current.id)} /> : null}
      {current?.kind === 'rank' ? <RankUpCard key={current.id} item={current} onDone={() => done(current.id)} /> : null}
    </CelebrateContext.Provider>
  );
}

/** Side job or mission: a banner slides down, XP counts up, the stat's daily bar fills with a glow. */
function MissionBanner({ item, onDone }: { item: Item & { kind: 'mission' }; onDone: () => void }) {
  const slide = useState(() => new Animated.Value(0))[0];
  const fill = useState(() => new Animated.Value(0))[0];
  const xp = useCountUp(item.xp, 700, 250);
  const color = HUD[item.stat];
  const from = Math.min(1, (item.dayFrom ?? 0) / DAILY_GOAL_XP);
  const to = Math.min(1, (item.dayTo ?? item.xp) / DAILY_GOAL_XP);

  useEffect(() => {
    buzz('light');
    Animated.sequence([
      Animated.spring(slide, { toValue: 1, useNativeDriver: NATIVE, friction: 7, tension: 70 }),
      Animated.delay(BANNER_MS - 600),
      Animated.timing(slide, { toValue: 0, duration: 280, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }),
    ]).start(({ finished }) => finished && onDone());
    Animated.timing(fill, { toValue: 1, duration: 800, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const width = fill.interpolate({ inputRange: [0, 1], outputRange: [`${from * 100}%`, `${to * 100}%`] });
  const glow = fill.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 0.6] });
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        alignItems: 'center',
        paddingTop: Platform.OS === 'ios' ? 56 : 16,
        paddingHorizontal: 12,
        opacity: slide,
        transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-140, 0] }) }],
      }}>
      <Pressable
        onPress={onDone}
        accessibilityRole="alert"
        accessibilityLabel={`${item.optional ? 'Side job' : 'Mission'} complete. ${item.title}. Plus ${item.xp} XP.`}
        style={{
          width: '100%',
          maxWidth: 420,
          backgroundColor: HUD.bg,
          borderColor: HUD.panelEdge,
          borderWidth: 1,
          borderTopColor: XP_GREEN,
          borderTopWidth: 3,
          borderRadius: 6,
          padding: 14,
          gap: 8,
          shadowColor: '#000',
          shadowOpacity: 0.7,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 12,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <StatIcon stat={item.stat} size={34} />
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.header, fontFamily: HEADER_FONT, fontSize: 22, lineHeight: 28, letterSpacing: 1 }}>
              {item.optional ? 'SIDE JOB COMPLETE' : 'MISSION COMPLETE'}
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.text, ...TYPE.label, fontWeight: '600' }}>
              {item.title.toUpperCase()}
            </Text>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: XP_GREEN, fontFamily: HEADER_FONT, fontSize: 26, lineHeight: 32 }}>
            +{xp} XP
          </Text>
        </View>
        <StatBarGlow stat={item.stat} color={color} width={width} glow={glow} />
      </Pressable>
    </Animated.View>
  );
}

function StatBarGlow({ stat, color, width, glow }: { stat: StatKey; color: string; width: Animated.AnimatedInterpolation<string>; glow: Animated.AnimatedInterpolation<number> }) {
  return (
    <View style={{ gap: 4 }}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.muted, ...TYPE.caption, fontWeight: '700', letterSpacing: 0.5 }}>
        {STAT_LABELS[stat].toUpperCase()} · TODAY
      </Text>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: HUD.panelEdge }}>
        <Animated.View style={{ width, height: 8, borderRadius: 4, backgroundColor: color }}>
          <Animated.View
            style={{
              position: 'absolute',
              top: -3,
              bottom: -3,
              left: -3,
              right: -3,
              borderRadius: 7,
              opacity: glow,
              boxShadow: `0 0 12px 2px ${color}`,
            }}
          />
        </Animated.View>
      </View>
    </View>
  );
}

/** Full-screen payoff for finishing a storyline: dark backdrop, big pink title, rolling XP, neon confetti. */
function StoryTakeover({ item, onDone }: { item: Item & { kind: 'story' }; onDone: () => void }) {
  const reduce = useReduceMotion();
  const pop = useState(() => new Animated.Value(0))[0];
  const xp = useCountUp(item.xp, 1400, 450);
  useEffect(() => {
    buzz('success');
    const t = setTimeout(() => buzz('success'), 450);
    Animated.spring(pop, { toValue: 1, useNativeDriver: NATIVE, friction: 6, tension: 60 }).start();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone}>
      <Pressable
        onPress={onDone}
        accessibilityRole="button"
        accessibilityLabel={`Storyline complete. ${item.title}. Plus ${item.xp} XP. Tap to continue.`}
        style={{ flex: 1, backgroundColor: 'rgba(5,6,10,0.94)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {reduce ? null : <Confetti />}
        <Animated.View
          style={{
            alignItems: 'center',
            gap: 10,
            opacity: pop,
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
          }}>
          <StatIcon stat={item.stat} size={56} />
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={{
              color: HUD.pink,
              fontFamily: HEADER_FONT,
              fontSize: 44,
              lineHeight: 52,
              letterSpacing: 2,
              textAlign: 'center',
              textShadowColor: HUD.pink,
              textShadowRadius: 18,
              textShadowOffset: { width: 0, height: 0 },
            }}>
            STORYLINE{'\n'}COMPLETE
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.text, fontFamily: HEADER_FONT, ...TYPE.itemTitle, letterSpacing: 1, textAlign: 'center' }}>
            {item.title.toUpperCase()}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: XP_GREEN, fontFamily: HEADER_FONT, fontSize: 40, lineHeight: 48, marginTop: 6 }}>
            +{xp} XP
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.muted, ...TYPE.caption, marginTop: 18, letterSpacing: 1 }}>
            TAP TO CONTINUE
          </Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

/** Follow-up card when lifetime XP crosses into a new rank. */
function RankUpCard({ item, onDone }: { item: Item & { kind: 'rank' }; onDone: () => void }) {
  const pop = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    buzz('success');
    Animated.spring(pop, { toValue: 1, useNativeDriver: NATIVE, friction: 5, tension: 80 }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone}>
      <Pressable
        onPress={onDone}
        accessibilityRole="button"
        accessibilityLabel={`Rank up. Rank ${item.level}, ${item.title}. Tap to continue.`}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Animated.View
          style={{
            width: '100%',
            maxWidth: 340,
            alignItems: 'center',
            gap: 6,
            backgroundColor: HUD.bg,
            borderColor: HUD.panelEdge,
            borderWidth: 1,
            borderTopColor: HUD.header,
            borderTopWidth: 3,
            borderRadius: 6,
            paddingVertical: 24,
            paddingHorizontal: 18,
            boxShadow: `0 0 28px rgba(255,223,128,0.35)`,
            opacity: pop,
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
          }}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.header, fontFamily: HEADER_FONT, fontSize: 36, lineHeight: 44, letterSpacing: 2 }}>
            RANK UP
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.pink, fontFamily: HEADER_FONT, fontSize: 64, lineHeight: 72 }}>
            {item.level}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.text, fontFamily: HEADER_FONT, ...TYPE.itemTitle, letterSpacing: 1 }}>
            {item.title.toUpperCase()}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.muted, ...TYPE.caption, marginTop: 14, letterSpacing: 1 }}>
            TAP TO CONTINUE
          </Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

type Piece = { x: number; drift: number; size: number; color: string; delay: number; duration: number; spin: number; tall: boolean };

function makePieces(count: number, width: number): Piece[] {
  return Array.from({ length: count }, (_, i) => ({
    x: Math.random() * width,
    drift: (Math.random() - 0.5) * 120,
    size: 6 + Math.random() * 6,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    delay: Math.random() * 700,
    duration: 1800 + Math.random() * 1400,
    spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540),
    tall: Math.random() < 0.5,
  }));
}

function Confetti({ count = 44 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  const [pieces] = useState(() => makePieces(count, width));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {pieces.map((p, i) => (
        <ConfettiPiece key={i} p={p} fall={height + 40} />
      ))}
    </View>
  );
}

function ConfettiPiece({ p, fall }: { p: Piece; fall: number }) {
  const t = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: p.duration, delay: p.delay, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: -20,
        left: p.x,
        width: p.size,
        height: p.tall ? p.size * 1.8 : p.size,
        borderRadius: p.tall ? 1 : p.size / 2,
        backgroundColor: p.color,
        boxShadow: `0 0 6px ${p.color}`,
        opacity: t.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, fall] }) },
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
          { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
        ],
      }}
    />
  );
}
