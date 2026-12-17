import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { HEADER_FONT, HUD, STAT_LABELS, type StatKey } from './palette';
import { StatIcon } from './stat-icon';
import { MAX_FONT_SCALE, TAP_TARGET, TYPE } from './type';
import { Button, ENTRY_CARD } from './ui';

const STAT_KEYS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

/**
 * Shared frame for every in-app pop-up: a floating entry card (pink top edge, sharp corners,
 * deep shadow) with the header-font title, a close ✕ and a divider. Tapping the dark backdrop closes it.
 */
export function Popup({
  visible = true,
  title,
  onClose,
  maxWidth = 420,
  children,
  actions,
}: {
  visible?: boolean;
  title: string;
  onClose: () => void;
  maxWidth?: number;
  children: ReactNode;
  /** Button row pinned under the body, e.g. <PopupActions />. */
  actions?: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* Modals render outside the app root, so drag gestures inside need their own root on Android. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Pressable
          onPress={onClose}
          accessibilityLabel="Close"
          style={{ flex: 1, backgroundColor: 'rgba(4,5,8,0.82)', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          {/* Inner Pressable swallows taps so only the backdrop closes. */}
          <Pressable
            onPress={() => {}}
            accessibilityViewIsModal
            style={[
              ENTRY_CARD,
              { width: '100%', maxWidth, maxHeight: '90%', backgroundColor: HUD.panel, padding: 0, shadowOpacity: 0.8, shadowRadius: 24, elevation: 12 },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 4, paddingTop: 10, paddingBottom: 8, gap: 8 }}>
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                accessibilityRole="header"
                style={{ flex: 1, color: HUD.header, fontFamily: HEADER_FONT, ...TYPE.itemTitle, letterSpacing: 1 }}>
                {title.toUpperCase()}
              </Text>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={6}
                style={({ pressed }) => ({ width: TAP_TARGET, height: TAP_TARGET, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
                <Text style={{ color: HUD.muted, fontSize: 20, fontWeight: '700' }}>✕</Text>
              </Pressable>
            </View>
            <View style={{ height: 1, backgroundColor: HUD.panelEdge }} />
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            {actions ? <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{actions}</View> : null}
          </Pressable>
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * The pop-up button row: optional extras on the left, then Cancel and the main action on the right.
 * Every pop-up uses this so the buttons sit in the same place.
 */
export function PopupActions({
  confirmLabel,
  onConfirm,
  onCancel,
  confirmColor = HUD.pink,
  disabled,
  leading,
}: {
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmColor?: string;
  disabled?: boolean;
  /** Shown on the left, e.g. Restore original or + Chapter. */
  leading?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: HUD.panelEdge, paddingTop: 12 }}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>{leading}</View>
      <Button small label="Cancel" color={HUD.muted} onPress={onCancel} />
      <Button small filled label={confirmLabel} color={disabled ? HUD.muted : confirmColor} onPress={() => (disabled ? undefined : onConfirm())} />
    </View>
  );
}

/** Drop-down for picking a stat (Health, Money, Skills, Reputation). Opens a list right under the field. */
export function StatSelect({ value, onChange, label = 'Stat' }: { value: StatKey; onChange: (k: StatKey) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: HUD.muted, ...TYPE.caption }}>
        {label}
      </Text>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="combobox"
        accessibilityLabel={`${label}: ${STAT_LABELS[value]}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          minHeight: TAP_TARGET,
          paddingHorizontal: 10,
          backgroundColor: HUD.bg,
          borderWidth: 1,
          borderColor: open ? HUD[value] : HUD.panelEdge,
          borderRadius: 8,
          opacity: pressed ? 0.7 : 1,
        })}>
        <StatIcon stat={value} size={24} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ flex: 1, color: HUD.text, ...TYPE.input, fontWeight: '600' }}>
          {STAT_LABELS[value]}
        </Text>
        <Text style={{ color: HUD.muted, fontSize: 14 }}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open ? (
        <View accessibilityRole="menu" style={{ backgroundColor: HUD.bg, borderWidth: 1, borderColor: HUD.panelEdge, borderRadius: 8, overflow: 'hidden' }}>
          {STAT_KEYS.map((k, i) => {
            const on = k === value;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  onChange(k);
                  setOpen(false);
                }}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  minHeight: TAP_TARGET,
                  paddingHorizontal: 10,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: HUD.panelEdge,
                  borderLeftWidth: 3,
                  borderLeftColor: on ? HUD[k] : 'transparent',
                  backgroundColor: pressed ? HUD.panel : 'transparent',
                })}>
                <StatIcon stat={k} size={24} />
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ flex: 1, color: on ? HUD[k] : HUD.text, ...TYPE.body, fontWeight: on ? '700' : '500' }}>
                  {STAT_LABELS[k]}
                </Text>
                {on ? <Text style={{ color: HUD[k], fontWeight: '700' }}>✓</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
