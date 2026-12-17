import type { ReactNode } from 'react';

import { Popup, PopupActions } from './popup';

/** In-app edit pop-up in the HUD style, matching ConfirmModal. Same on web and native. */
export function EditModal({
  visible,
  title,
  children,
  onSave,
  onCancel,
  saveDisabled,
  saveLabel = 'Save',
  footer,
}: {
  visible: boolean;
  title: string;
  children: ReactNode;
  onSave: () => void;
  onCancel: () => void;
  saveDisabled?: boolean;
  saveLabel?: string;
  /** Extra actions on the left of the button row, e.g. Restore original. */
  footer?: ReactNode;
}) {
  return (
    <Popup
      visible={visible}
      title={title}
      onClose={onCancel}
      actions={<PopupActions confirmLabel={saveLabel} onConfirm={onSave} onCancel={onCancel} disabled={saveDisabled} leading={footer} />}>
      {children}
    </Popup>
  );
}
