type SpeechRecCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function isBrowserSpeechSupported(): boolean {
  const w = window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startFallbackListening(
  lang: string,
  onTranscript: (text: string, isFinal: boolean) => void,
  onError: (msg: string) => void,
  onEnd: () => void
): () => void {
  const w = window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    onError('এই browser-এ Speech Recognition নেই।');
    return () => {};
  }
  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (ev) => {
    const last = ev.results[ev.results.length - 1];
    if (last?.[0]?.transcript) {
      onTranscript(last[0].transcript, last.isFinal);
    }
  };
  rec.onerror = (ev) => onError(`Voice error: ${ev.error}`);
  rec.onend = onEnd;
  rec.start();
  return () => rec.stop();
}

export function speakText(text: string, lang: string, voiceName?: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang;
  const voices = window.speechSynthesis.getVoices();
  const match = voices.find((v) => v.name === voiceName) || voices.find((v) => v.lang.startsWith(lang.slice(0, 2)));
  if (match) utter.voice = match;
  window.speechSynthesis.speak(utter);
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
