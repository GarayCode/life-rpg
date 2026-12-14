import type { ReactNode } from 'react';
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
 * Rows are expected to be the same height (chapter fields are). Works on web and on the phone.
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
  const step = useSharedValue(0);
  const active = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const onLayout = (e: LayoutChangeEvent) => {
    step.value = e.nativeEvent.layout.height + gap;
  };
  return (
    <View style={{ gap }}>
      {items.map((item, i) => (
        <ReorderRow key={keyOf(item, i)} index={i} count={items.length} step={step} active={active} dragY={dragY} onMove={onMove} onLayout={i === 0 ? onLayout : undefined}>
          {renderItem(item, i)}
        </ReorderRow>
      ))}
    </View>
  );
}

function ReorderRow({
  index,
  count,
  step,
  active,
  dragY,
  onMove,
  onLayout,
  children,
}: {
  index: number;
  count: number;
  step: SharedValue<number>;
  active: SharedValue<number>;
  dragY: SharedValue<number>;
  onMove: (from: number, to: number) => void;
  onLayout?: (e: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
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
      const s = step.value || 1;
      const to = Math.max(0, Math.min(count - 1, Math.round(index + dragY.value / s)));
      scheduleOnRN(drop, index, to);
    },
  });
  const style = useAnimatedStyle(() => {
    const a = active.value;
    if (a === index) {
      return { transform: [{ translateY: dragY.value }, { scale: 1.03 }], zIndex: 10, opacity: 0.95, borderColor: HUD.pink };
    }
    let shift = 0;
    if (a >= 0) {
      const s = step.value;
      const target = Math.max(0, Math.min(count - 1, Math.round(a + dragY.value / (s || 1))));
      if (a < index && target >= index) shift = -s;
      else if (a > index && target <= index) shift = s;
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
