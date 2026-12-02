/** Says a short phrase aloud with the device's own voice, replacing anything still being spoken. */
export function speak(text: string): void {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language;
    synth.speak(utterance);
  } catch {
    // Speech is a bonus; devices without it stay silent.
  }
}
