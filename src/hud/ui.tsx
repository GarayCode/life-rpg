import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type DimensionValue, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomTabInset, MaxContentWidth } from '@/constants/theme';

import { HEADER_FONT, HUD } from './palette';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <View style={styles.root}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.column}>{children}</View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.panel}>
      {title ? <Text style={styles.panelTitle}>{title.toUpperCase()}</Text> : null}
      {children}
    </View>
  );
}

export function Bar({ value, color, height = 10 }: { value: number; color: string; height?: number }) {
  return (
    <View style={[styles.barTrack, { height }]}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color, height, borderRadius: height / 2 }} />
    </View>
  );
}

export function Button({
  label,
  onPress,
  color = HUD.xp,
  small,
  width,
  filled,
  plain,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  small?: boolean;
  /** Fixed width, for rows of buttons that should line up. */
  width?: DimensionValue;
  /** Solid background in `color` with white text. */
  filled?: boolean;
  /** Text only, dimmed: no border or background, still tappable. */
  plain?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, small && styles.buttonSmall, { borderColor: color, opacity: (pressed ? 0.6 : 1) * (plain ? 0.55 : 1) }, filled ? { backgroundColor: color } : null, plain ? { borderWidth: 0, borderColor: 'transparent' } : null, width ? { width, justifyContent: 'center', alignSelf: 'center' } : null]}>
      <Text style={[styles.buttonText, { color: filled ? '#FFFFFF' : color, textAlign: 'center' }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput placeholderTextColor={HUD.muted} style={styles.input} {...props} />
    </View>
  );
}

export function T({ children, muted, size = 15, bold, color }: { children: ReactNode; muted?: boolean; size?: number; bold?: boolean; color?: string }) {
  return (
    <Text style={{ color: color ?? (muted ? HUD.muted : HUD.text), fontSize: size, fontWeight: bold ? '700' : '500' }}>{children}</Text>
  );
}

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: HUD.bg },
  scroll: { paddingHorizontal: 16, paddingTop: Platform.OS === 'web' ? 88 : 16, paddingBottom: BottomTabInset + 96, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: 12 },
  panel: { backgroundColor: HUD.panel, borderColor: HUD.panelEdge, borderWidth: 1, borderRadius: 12, padding: 14, gap: 10 },
  panelTitle: { color: HUD.header, fontFamily: HEADER_FONT, fontSize: 20, letterSpacing: 1 },
  barTrack: { backgroundColor: HUD.panelEdge, borderRadius: 6, overflow: 'hidden' },
  button: { borderWidth: 1.5, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' },
  buttonSmall: { paddingVertical: 6, paddingHorizontal: 10 },
  buttonText: { fontWeight: '700', fontSize: 14, letterSpacing: 0.5 },
  field: { flex: 1, minWidth: 140, gap: 4 },
  fieldLabel: { color: HUD.muted, fontSize: 12 },
  input: { color: HUD.text, backgroundColor: HUD.bg, borderColor: HUD.panelEdge, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
});
