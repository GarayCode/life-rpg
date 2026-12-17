import { HUD } from './palette';
import { Popup, PopupActions } from './popup';
import { T } from './ui';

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
    <Popup
      visible={visible}
      title={title}
      onClose={onCancel}
      maxWidth={360}
      actions={<PopupActions confirmLabel={confirmLabel} confirmColor={confirmColor} onConfirm={onConfirm} onCancel={onCancel} />}>
      <T>{message}</T>
    </Popup>
  );
}
