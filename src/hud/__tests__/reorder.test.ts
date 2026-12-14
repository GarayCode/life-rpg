import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ View: 'View' }));
vi.mock('react-native-gesture-handler', () => ({ GestureDetector: 'GestureDetector', usePanGesture: () => ({}) }));
vi.mock('react-native-reanimated', () => ({ default: { View: 'View' }, useAnimatedStyle: () => ({}), useSharedValue: (v: unknown) => ({ value: v }), withTiming: (v: unknown) => v }));
vi.mock('react-native-worklets', () => ({ scheduleOnRN: () => {} }));

import { moveTo } from '../reorder-list';

describe('moveTo', () => {
  it('moves an item down and up', () => {
    expect(moveTo(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveTo(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });
  it('clamps and ignores no-ops', () => {
    expect(moveTo(['a', 'b'], 0, 9)).toEqual(['b', 'a']);
    const same = ['a', 'b'];
    expect(moveTo(same, 1, 1)).toBe(same);
  });
});
