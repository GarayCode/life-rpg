import type { ReactNode } from 'react';

import { Popup } from '@/hud/popup';

/**
 * In-app pop-up for "+ Add …" forms. The form inside ends with <PopupActions /> for its Add / Cancel buttons;
 * tapping the dark backdrop or ✕ also cancels.
 */
export function FormModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Popup title={title} onClose={onClose}>
      {children}
    </Popup>
  );
}
