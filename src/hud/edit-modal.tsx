import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { HEADER_FONT, HUD } from './palette';
import { Button } from './ui';

/** In-app edit pop-up in the HUD style, matching ConfirmModal. Same on web and native. */
export function EditModal({
  visible,
  title,
  children,
  onSave,
  onCancel,
  saveDisabled,
  footer,
}: {
  visible: boolean;
  title: string;
  children: ReactNode;
  onSave: () => void;
  onCancel: () => void;
  saveDisabled?: boolean;
  /** Extra actions on the left of the button row, e.g. Restore original. */
  footer?: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      {/* Modals render outside the app root, so drag-to-reorder inside needs its own gesture root on Android. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Pressable
          onPress={onCancel}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          {/* Inner Pressable swallows taps so only the backdrop cancels. */}
          <Pressable
            onPress={() => {}}
            style={{ width: '100%', maxWidth: 420, maxHeight: '90%', backgroundColor: HUD.panel, borderColor: HUD.panelEdge, borderWidth: 1, borderRadius: 12, padding: 18, gap: 12 }}>
            <Text style={{ color: HUD.header, fontFamily: HEADER_FONT, fontSize: 20, letterSpacing: 1 }}>{title.toUpperCase()}</Text>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
              <View style={{ flex: 1 }}>{footer}</View>
              <Button small label="Cancel" color={HUD.muted} onPress={onCancel} />
              <Button small filled label="Save" color={saveDisabled ? HUD.muted : HUD.pink} onPress={() => (saveDisabled ? undefined : onSave())} />
            </View>
          </Pressable>
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}
