/** Dictation through the browser's built-in speech recognition (Chrome, Edge, Safari). */
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const Ctor = (): (new () => Recognition) | undefined =>
  typeof window === 'undefined' ? undefined : ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition);

export const speechSupported = () => !!Ctor();

export type Dictation = { onText: (text: string, final: boolean) => void; onEnd: () => void; onError: (message: string) => void };

/** Starts listening; returns a function that stops it. One phrase per run. */
export function startDictation({ onText, onEnd, onError }: Dictation): () => void {
  const R = Ctor();
  if (!R) {
    onError('Voice input isn’t supported in this browser.');
    onEnd();
    return () => {};
  }
  const rec = new R();
  rec.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (e) => {
    let text = '';
    let final = true;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      if (!e.results[i].isFinal) final = false;
    }
    onText(text.trim(), final);
  };
  rec.onerror = (e) =>
    onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone access is blocked. Allow it in your browser settings.' : e.error === 'no-speech' ? 'Didn’t catch that. Tap the mic and try again.' : `Voice input stopped (${e.error}).`);
  rec.onend = onEnd;
  rec.start();
  return () => rec.stop();
}
