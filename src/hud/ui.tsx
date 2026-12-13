import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type DimensionValue, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomTabInset, MaxContentWidth, webTopInset } from '@/constants/theme';

import { HEADER_FONT, HUD } from './palette';
import { MAX_FONT_SCALE, TAP_TARGET, TYPE, type TypeVariant } from './type';

export function Screen({ children, gap }: { children: ReactNode; /** Space between panels; default 12. */ gap?: number }) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.root}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={[styles.scroll, Platform.OS === 'web' && { paddingTop: webTopInset(width) }]}>
          <View style={[styles.column, gap !== undefined ? { gap } : null]}>{children}</View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export function Panel({
  title,
  big,
  leading,
  subtitle,
  children,
}: {
  title?: string;
  /** Larger header (Missions sections). */
  big?: boolean;
  /** Shown left of the title on the same line, e.g. an avatar. */
  leading?: ReactNode;
  /** Shown right under the title, beside `leading` (e.g. the date). */
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  const heading = title ? <Text style={[styles.panelTitle, big ? { fontSize: 27, lineHeight: 34 } : null]}>{title.toUpperCase()}</Text> : null;
  return (
    <View style={styles.panel}>
      {leading ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {leading}
          <View style={{ flex: 1 }}>
            {heading}
            {subtitle}
          </View>
        </View>
      ) : (
        heading
      )}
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

export function T({
  children,
  muted,
  variant = 'body',
  size,
  bold,
  color,
}: {
  children: ReactNode;
  muted?: boolean;
  /** Type scale step; see `TYPE`. */
  variant?: TypeVariant;
  /** One-off size override. Prefer `variant`. */
  size?: number;
  bold?: boolean;
  color?: string;
}) {
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[TYPE[variant], size ? { fontSize: size, lineHeight: Math.round(size * 1.3) } : null, { color: color ?? (muted ? HUD.muted : HUD.text), fontWeight: bold ? '700' : '500' }]}>
      {children}
    </Text>
  );
}

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: HUD.bg },
  scroll: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: BottomTabInset + 96, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: 12 },
  panel: { backgroundColor: HUD.panel, borderColor: HUD.panelEdge, borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  panelTitle: { color: HUD.header, fontFamily: HEADER_FONT, ...TYPE.title, letterSpacing: 1 },
  barTrack: { backgroundColor: HUD.panelEdge, borderRadius: 6, overflow: 'hidden' },
  button: { borderWidth: 1.5, borderRadius: 8, minHeight: TAP_TARGET, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { minHeight: 38, paddingVertical: 6, paddingHorizontal: 12 },
  buttonText: { fontWeight: '700', ...TYPE.button, letterSpacing: 0.5 },
  field: { flex: 1, minWidth: 140, gap: 4 },
  fieldLabel: { color: HUD.muted, ...TYPE.caption },
  input: { color: HUD.text, backgroundColor: HUD.bg, borderColor: HUD.panelEdge, borderWidth: 1, borderRadius: 8, minHeight: TAP_TARGET, paddingHorizontal: 12, paddingVertical: 10, ...TYPE.input },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
});
