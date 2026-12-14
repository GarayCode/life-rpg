import { Modal, Pressable, Text, View } from 'react-native';

import { HEADER_FONT, HUD } from './palette';
import { Button, T } from './ui';

/** In-app "are you sure?" pop-up in the HUD style. Same on web and native. */
export function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel = 'Remove',
  confirmColor = HUD.health,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmColor?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        onPress={onCancel}
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {/* Inner Pressable swallows taps so only the backdrop cancels. */}
        <Pressable
          onPress={() => {}}
          style={{ width: '100%', maxWidth: 360, backgroundColor: HUD.panel, borderColor: HUD.panelEdge, borderWidth: 1, borderRadius: 12, padding: 18, gap: 12 }}>
          <Text style={{ color: HUD.header, fontFamily: HEADER_FONT, fontSize: 20, letterSpacing: 1 }}>{title.toUpperCase()}</Text>
          <T>{message}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <Button small label="Cancel" color={HUD.muted} onPress={onCancel} />
            <Button small filled label={confirmLabel} color={confirmColor} onPress={onConfirm} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
