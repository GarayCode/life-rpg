import { useEffect, useRef, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { HUD } from './palette';

/** How long to press before a row lifts, in ms. */
const HOLD_MS = 300;

/** Returns a copy with the item at `from` moved to `to`. */
export function moveTo<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item);
  return next;
}

/**
 * A vertical list whose rows can be reordered: press and hold a row until it lifts, then drag it into place.
 * Rows may differ in height (story cards do). Works on web and on the phone.
 */
export function ReorderList<T>({
  items,
  keyOf,
  onMove,
  renderItem,
  gap = 10,
}: {
  items: T[];
  keyOf: (item: T, index: number) => string;
  onMove: (from: number, to: number) => void;
  renderItem: (item: T, index: number) => ReactNode;
  gap?: number;
}) {
  const heights = useSharedValue<number[]>([]);
  const active = useSharedValue(-1);
  const dragY = useSharedValue(0);
  // Heights are kept per row key, so they follow a row when the order changes.
  const byKey = useRef(new Map<string, number>());
  const keys = items.map(keyOf);
  const order = keys.join('\n');
  const sync = () => {
    heights.value = order.split('\n').map((k) => byKey.current.get(k) ?? 0);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(sync, [order]);
  const report = (key: string, h: number) => {
    if (byKey.current.get(key) === h) return;
    byKey.current.set(key, h);
    sync();
  };
  return (
    <View style={{ gap }}>
      {items.map((item, i) => (
        <ReorderRow key={keys[i]} rowKey={keys[i]} report={report} index={i} count={items.length} gap={gap} heights={heights} active={active} dragY={dragY} onMove={onMove}>
          {renderItem(item, i)}
        </ReorderRow>
      ))}
    </View>
  );
}

/** Where the dragged row would land: how many other rows have their middle above the dragged row's middle. */
function targetIndex(heights: number[], count: number, a: number, dy: number, gap: number) {
  'worklet';
  let top = 0;
  let aTop = 0;
  for (let j = 0; j < a; j++) top += (heights[j] ?? 0) + gap;
  aTop = top;
  const center = aTop + (heights[a] ?? 0) / 2 + dy;
  let t = 0;
  let y = 0;
  for (let j = 0; j < count; j++) {
    const h = heights[j] ?? 0;
    if (j !== a && y + h / 2 < center) t++;
    y += h + gap;
  }
  return t;
}

function ReorderRow({
  rowKey,
  report,
  index,
  count,
  gap,
  heights,
  active,
  dragY,
  onMove,
  children,
}: {
  rowKey: string;
  report: (key: string, height: number) => void;
  index: number;
  count: number;
  gap: number;
  heights: SharedValue<number[]>;
  active: SharedValue<number>;
  dragY: SharedValue<number>;
  onMove: (from: number, to: number) => void;
  children: ReactNode;
}) {
  const onLayout = (e: LayoutChangeEvent) => report(rowKey, e.nativeEvent.layout.height);
  const drop = (from: number, to: number) => {
    onMove(from, to);
    // Clear the drag after React has put the rows in their new order, so nothing jumps back.
    requestAnimationFrame(() => {
      active.value = -1;
      dragY.value = 0;
    });
  };
  const pan = usePanGesture({
    activateAfterLongPress: HOLD_MS,
    onActivate: () => {
      'worklet';
      active.value = index;
      dragY.value = 0;
    },
    onUpdate: (e) => {
      'worklet';
      dragY.value = e.translationY;
    },
    onDeactivate: () => {
      'worklet';
      if (active.value !== index) return;
      scheduleOnRN(drop, index, targetIndex(heights.value, count, index, dragY.value, gap));
    },
  });
  const style = useAnimatedStyle(() => {
    const a = active.value;
    if (a === index) {
      return { transform: [{ translateY: dragY.value }, { scale: 1.03 }], zIndex: 10, opacity: 0.95, borderColor: HUD.pink };
    }
    let shift = 0;
    if (a >= 0) {
      const t = targetIndex(heights.value, count, a, dragY.value, gap);
      const s = (heights.value[a] ?? 0) + gap;
      if (a < index && t >= index) shift = -s;
      else if (a > index && t <= index) shift = s;
    }
    return { transform: [{ translateY: withTiming(shift, { duration: 120 }) }, { scale: 1 }], zIndex: 0, opacity: 1, borderColor: 'transparent' };
  });
  return (
    <GestureDetector gesture={pan}>
      <Animated.View onLayout={onLayout} style={[{ borderWidth: 1, borderRadius: 8, marginHorizontal: -1 }, style]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
