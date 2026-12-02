/** Rising major arpeggio, as frequencies in Hz: C5, E5, G5, C6. */
const CHIME_NOTES_HZ = [523.25, 659.25, 783.99, 1046.5] as const;
const NOTE_SPACING_S = 0.09;
const NOTE_LENGTH_S = 0.45;
const LAST_NOTE_LENGTH_S = 0.8;
const ATTACK_S = 0.01;
const PEAK_GAIN = 0.18;
/** Exponential ramps cannot reach zero, so notes fade to this instead. */
const SILENT_GAIN = 0.0001;
const CHIME_WAVE: OscillatorType = 'triangle';

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  try {
    context ??= new AudioContext();
    // Phones start audio suspended until a tap resumes it.
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** Wakes audio during a tap, so a chime that plays later in the same flow is allowed to sound. */
export function unlockAudio(): void {
  audioContext();
}

/** Short celebratory chime, synthesized so no sound file is needed. */
export function playChime(): void {
  const ctx = audioContext();
  if (!ctx) return;
  const start = ctx.currentTime;
  CHIME_NOTES_HZ.forEach((frequency, i) => {
    const at = start + i * NOTE_SPACING_S;
    const length = i === CHIME_NOTES_HZ.length - 1 ? LAST_NOTE_LENGTH_S : NOTE_LENGTH_S;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = CHIME_WAVE;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(SILENT_GAIN, at);
    gain.gain.exponentialRampToValueAtTime(PEAK_GAIN, at + ATTACK_S);
    gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, at + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
  });
}
