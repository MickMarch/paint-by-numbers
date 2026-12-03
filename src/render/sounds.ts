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

/** Engine roar: filtered noise for the thrust and a low hum, swelling then fading as the rocket climbs. */
const ENGINE_LENGTH_S = 3.2;
const ENGINE_SWELL_S = 0.5;
const ENGINE_PEAK_GAIN = 0.35;
const ENGINE_LOWPASS_START_HZ = 300;
const ENGINE_LOWPASS_PEAK_HZ = 1100;
const ENGINE_HUM_HZ = 55;
const ENGINE_HUM_GAIN = 0.25;
const ENGINE_HUM_WAVE: OscillatorType = 'sawtooth';
const NOISE_SPREAD = 2;

export function playRocketEngine(): void {
  const ctx = audioContext();
  if (!ctx) return;
  const start = ctx.currentTime;
  const end = start + ENGINE_LENGTH_S;

  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * ENGINE_LENGTH_S), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * NOISE_SPREAD - 1;
  const thrust = ctx.createBufferSource();
  thrust.buffer = noise;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(ENGINE_LOWPASS_START_HZ, start);
  filter.frequency.exponentialRampToValueAtTime(ENGINE_LOWPASS_PEAK_HZ, start + ENGINE_SWELL_S);
  filter.frequency.exponentialRampToValueAtTime(ENGINE_LOWPASS_START_HZ, end);

  const hum = ctx.createOscillator();
  hum.type = ENGINE_HUM_WAVE;
  hum.frequency.value = ENGINE_HUM_HZ;
  const humGain = ctx.createGain();
  humGain.gain.value = ENGINE_HUM_GAIN;

  const volume = ctx.createGain();
  volume.gain.setValueAtTime(SILENT_GAIN, start);
  volume.gain.exponentialRampToValueAtTime(ENGINE_PEAK_GAIN, start + ENGINE_SWELL_S);
  volume.gain.exponentialRampToValueAtTime(SILENT_GAIN, end);

  thrust.connect(filter).connect(volume);
  hum.connect(humGain).connect(filter);
  volume.connect(ctx.destination);
  thrust.start(start);
  hum.start(start);
  thrust.stop(end);
  hum.stop(end);
}
