/**
 * Native dictation needs a speech recognition module in a development build; until one is added,
 * the mic button is hidden on phones and the keyboard's own mic works in the Quick add box.
 */
export const speechSupported = () => false;

export type Dictation = { onText: (text: string, final: boolean) => void; onEnd: () => void; onError: (message: string) => void };

export function startDictation({ onEnd }: Dictation): () => void {
  onEnd();
  return () => {};
}
