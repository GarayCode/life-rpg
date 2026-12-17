import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { HEADER_FONT, HUD } from '@/hud/palette';

/**
 * In-app pop-up for "+ Add …" forms. The form inside brings its own Add / Cancel buttons;
 * tapping the dark backdrop also cancels.
 */
export function FormModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      {/* Modals render outside the app root, so drag gestures inside need their own root on Android. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Pressable
          onPress={onClose}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <Pressable
            onPress={() => {}}
            style={{ width: '100%', maxWidth: 420, maxHeight: '90%', backgroundColor: HUD.panel, borderColor: HUD.panelEdge, borderWidth: 1, borderRadius: 12, padding: 18, gap: 12 }}>
            <Text style={{ color: HUD.header, fontFamily: HEADER_FONT, fontSize: 20, letterSpacing: 1 }}>{title.toUpperCase()}</Text>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </Pressable>
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}
