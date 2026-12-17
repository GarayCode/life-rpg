import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type DimensionValue, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopNav } from '@/components/top-nav';
import { BottomTabInset, MaxContentWidth } from '@/constants/theme';

import { HEADER_FONT, HUD } from './palette';
import { MAX_FONT_SCALE, TAP_TARGET, TYPE, type TypeVariant } from './type';

export function Screen({ children, gap }: { children: ReactNode; /** Space between panels; default 12. */ gap?: number }) {
  return (
    <View style={styles.root}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <TopNav />
          <View style={[styles.column, gap !== undefined ? { gap } : null]}>{children}</View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export function Panel({
  title,
  leading,
  subtitle,
  bare,
  collapsed,
  onToggle,
  children,
}: {
  title?: string;
  /** With `onToggle`, the title becomes a tap target that hides or shows everything below it. */
  collapsed?: boolean;
  onToggle?: () => void;
  /** No box or outline; content keeps the same inset (and width) as a boxed panel. */
  bare?: boolean;
  /** Shown left of the title on the same line, e.g. an avatar. */
  leading?: ReactNode;
  /** Shown right under the title, beside `leading` (e.g. the date). */
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  const label = title ? <Text style={styles.panelTitle}>{title.toUpperCase()}</Text> : null;
  const heading =
    label && onToggle ? (
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${collapsed ? 'Show' : 'Hide'} ${title}`}
        accessibilityState={{ expanded: !collapsed }}
        hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TAP_TARGET }}>
        {label}
        <Text style={{ color: HUD.muted, fontSize: TYPE.title.fontSize }}>{collapsed ? '▸' : '▾'}</Text>
      </Pressable>
    ) : (
      label
    );
  return (
    <View style={[styles.panel, bare ? { backgroundColor: 'transparent', borderColor: 'transparent' } : null]}>
      {leading ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {leading}
          <View style={{ flex: 1 }}>
            {heading}
            {subtitle}
          </View>
        </View>
      ) : subtitle ? (
        <View>
          {heading}
          {subtitle}
        </View>
      ) : (
        heading
      )}
      {onToggle && collapsed ? null : children}
    </View>
  );
}

/** Space between sections (panels) on every tab. */
export const SECTION_GAP = 24;

/** Extra space between a section's intro text and its first entry card (on top of the panel gap). */
export const SECTION_INTRO_GAP = 22;

/** Entry card: dark box, thin pink top edge, lifted with a soft shadow. */
export const ENTRY_CARD = {
  backgroundColor: HUD.bg,
  borderColor: HUD.panelEdge,
  borderWidth: 1,
  borderTopColor: HUD.pink,
  borderTopWidth: 3,
  borderRadius: 4,
  padding: 12,
  shadowColor: '#000',
  shadowOpacity: 0.55,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 6,
} as const;

/** Entry titles: caps in the header font. */
export const ITEM_TITLE = { color: HUD.text, fontFamily: HEADER_FONT, ...TYPE.itemTitle, letterSpacing: 0.5 } as const;

/** A floating entry card. */
export function Card({
  children,
  gap = 6,
  noAccent,
  style,
}: {
  children: ReactNode;
  gap?: number;
  /** Drop the pink top line (plain edge all round). */
  noAccent?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[ENTRY_CARD, { gap }, noAccent ? { borderTopColor: HUD.panelEdge, borderTopWidth: 1 } : null, style]}>{children}</View>;
}

/** Entry title in caps, header font. */
export function CardTitle({ children, color }: { children: string; color?: string }) {
  return (
    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[ITEM_TITLE, color ? { color } : null]}>
      {children.toUpperCase()}
    </Text>
  );
}

/** A section's intro line, with the standard space before its first card. */
export function SectionIntro({ children }: { children: ReactNode }) {
  return (
    <View style={{ marginBottom: SECTION_INTRO_GAP }}>
      <T muted variant="label">
        {children}
      </T>
    </View>
  );
}

/** Line under a section header, e.g. today's date: yellow caps. */
export function SectionSubtitle({ children }: { children: string }) {
  return (
    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.header, ...TYPE.label, fontWeight: '700', letterSpacing: 0.3 }}>
      {children.toUpperCase()}
    </Text>
  );
}

/** Small dimmed text button under an entry (Edit, Remove). */
export function TextAction({ label, a11y, onPress }: { label: string; a11y?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} onPress={onPress} hitSlop={8} style={{ alignSelf: 'flex-start', paddingTop: 2 }}>
      <T muted variant="caption">
        {label}
      </T>
    </Pressable>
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
  scroll: { paddingHorizontal: 16, paddingTop: 16, gap: 12, paddingBottom: BottomTabInset + 160, alignItems: 'center' },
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
