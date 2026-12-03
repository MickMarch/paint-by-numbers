/** Longest wait for speech to report it finished; some devices never do. */
const SPEECH_END_FALLBACK_MS = 2500;

/**
 * Says a short phrase aloud with the device's own voice, replacing anything still being
 * spoken. onEnd runs once when speech finishes, or right away when there is no speech.
 */
export function speak(text: string, onEnd?: () => void): void {
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    onEnd?.();
  };
  try {
    const synth = window.speechSynthesis;
    if (!synth) {
      finish();
      return;
    }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language;
    if (onEnd) {
      utterance.onend = finish;
      utterance.onerror = finish;
      window.setTimeout(finish, SPEECH_END_FALLBACK_MS);
    }
    synth.speak(utterance);
  } catch {
    // Speech is a bonus; devices without it stay silent.
    finish();
  }
}
