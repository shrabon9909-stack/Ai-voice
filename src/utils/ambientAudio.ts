import { encodeWavFromInt16, extractPcmInt16 } from './audioMastering';

export type AmbiencePreset = 'none' | 'tanpura' | 'twilight_pad';

export interface AmbienceMixOptions {
  preset: AmbiencePreset;
  ambienceLevel: number; // 0.0 to 0.35 (default ~0.14)
  includeSoftChime?: boolean;
}

/**
 * Generates a gentle, warm Tanpura / Shruti harmonic drone in C# (138.59 Hz)
 * with soft fifth (G#3 = 207.65 Hz) and upper Sa (C#4 = 277.18 Hz) plus slow LFO breathing.
 */
export function synthesizeTanpuraDrone(
  numSamples: number,
  sampleRate = 24000
): Float64Array {
  const buf = new Float64Array(numSamples);
  const fRoot = 138.59; // C#3
  const fFifth = 207.65; // G#3
  const fOctave = 277.18; // C#4

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    // Slow meditative breathing modulation
    const breath1 = 0.55 + 0.45 * Math.sin(2 * Math.PI * 0.14 * t);
    const breath2 = 0.55 + 0.45 * Math.sin(2 * Math.PI * 0.19 * t + 1.4);

    // Subtle plucked string swell every ~3.2s
    const cyclePos = (t % 3.2) / 3.2;
    const pluckEnv = Math.exp(-cyclePos * 2.2) * (1 - Math.exp(-cyclePos * 28));

    const root =
      Math.sin(2 * Math.PI * fRoot * t) * 0.42 +
      Math.sin(2 * Math.PI * fRoot * 2 * t) * 0.14;
    const fifth = Math.sin(2 * Math.PI * fFifth * t) * 0.25 * breath1;
    const octave =
      (Math.sin(2 * Math.PI * fOctave * t) * 0.16 +
        Math.sin(2 * Math.PI * fOctave * 2 * t) * 0.04) *
      (0.5 + 0.5 * pluckEnv) *
      breath2;

    buf[i] = root + fifth + octave;
  }

  return buf;
}

/**
 * Generates a soft, airy twilight ambient pad (warm sine & fifth harmonics)
 * tailored for peaceful devotional narration.
 */
export function synthesizeTwilightPad(
  numSamples: number,
  sampleRate = 24000
): Float64Array {
  const buf = new Float64Array(numSamples);
  const f1 = 146.83; // D3
  const f2 = 220.0; // A3
  const f3 = 293.66; // D4
  const f4 = 329.63; // E4 (gentle sus2 warmth)

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const swellA = 0.6 + 0.4 * Math.sin(2 * Math.PI * 0.09 * t);
    const swellB = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.13 * t + 2.1);

    const v =
      Math.sin(2 * Math.PI * f1 * t) * 0.38 +
      Math.sin(2 * Math.PI * f2 * t) * 0.26 * swellA +
      Math.sin(2 * Math.PI * f3 * t) * 0.18 * swellB +
      Math.sin(2 * Math.PI * f4 * t) * 0.08 * swellA * swellB;

    buf[i] = v;
  }

  return buf;
}

/**
 * Adds a gentle temple chime / meditation bell (soft overtones, 1.8s decay)
 * at a given sample offset without harsh metallic transients.
 */
export function overlaySoftChime(
  target: Float64Array,
  startSample: number,
  sampleRate = 24000,
  amplitude = 0.18
): void {
  const durationSamples = Math.floor(sampleRate * 2.2);
  const fBase = 554.37; // C#5 warm bell fundamental

  for (let k = 0; k < durationSamples; k += 1) {
    const idx = startSample + k;
    if (idx < 0 || idx >= target.length) continue;
    const t = k / sampleRate;
    const attack = Math.min(1, t / 0.025); // 25ms soft strike
    const decay = Math.exp(-t * 2.1);
    const bell =
      Math.sin(2 * Math.PI * fBase * t) * 0.65 +
      Math.sin(2 * Math.PI * (fBase * 2.0) * t) * 0.22 * Math.exp(-t * 3.0) +
      Math.sin(2 * Math.PI * (fBase * 2.756) * t) * 0.08 * Math.exp(-t * 4.5);

    target[idx] += bell * attack * decay * amplitude;
  }
}

/**
 * Mixes a mastered voice WAV buffer with subtle ambient music/SFX,
 * automatically ducking the music whenever the narrator speaks and applying
 * gentle fade-in / fade-out envelopes.
 */
export function mixVoiceWithAmbience(
  voiceWavBytes: Uint8Array,
  options: AmbienceMixOptions
): Uint8Array {
  const { preset, ambienceLevel, includeSoftChime = false } = options;
  if (preset === 'none' && !includeSoftChime) {
    return voiceWavBytes;
  }

  const { sampleRate, numChannels, samples: voiceSamples } = extractPcmInt16(voiceWavBytes);
  const n = voiceSamples.length;
  if (n === 0) return voiceWavBytes;

  const bed =
    preset === 'tanpura'
      ? synthesizeTanpuraDrone(n, sampleRate)
      : preset === 'twilight_pad'
      ? synthesizeTwilightPad(n, sampleRate)
      : new Float64Array(n);

  if (includeSoftChime) {
    overlaySoftChime(bed, Math.floor(sampleRate * 0.12), sampleRate, 0.22);
    const closingPos = Math.max(0, n - Math.floor(sampleRate * 2.4));
    overlaySoftChime(bed, closingPos, sampleRate, 0.18);
  }

  // Compute smoothed speech envelope for gentle auto-ducking
  const clampedLevel = Math.min(0.35, Math.max(0, ambienceLevel));
  const envRelease = Math.exp(-1 / (sampleRate * 0.25));
  const envAttack = Math.exp(-1 / (sampleRate * 0.02));
  let speechEnv = 0;

  const fadeInSamples = Math.min(Math.floor(sampleRate * 0.8), Math.floor(n / 4));
  const fadeOutSamples = Math.min(Math.floor(sampleRate * 1.4), Math.floor(n / 3));

  const out = new Int16Array(n);
  for (let i = 0; i < n; i += 1) {
    const vNorm = voiceSamples[i] / 32768;
    const absV = Math.abs(vNorm);

    if (absV > speechEnv) {
      speechEnv = envAttack * speechEnv + (1 - envAttack) * absV;
    } else {
      speechEnv = envRelease * speechEnv + (1 - envRelease) * absV;
    }

    // Duck music down to ~45% when voice is active
    const speechActiveFactor = Math.min(1, speechEnv / 0.04);
    const duckGain = 1.0 - 0.55 * speechActiveFactor;

    let globalFade = 1.0;
    if (fadeInSamples > 0 && i < fadeInSamples) {
      globalFade = i / fadeInSamples;
    } else if (fadeOutSamples > 0 && i >= n - fadeOutSamples) {
      globalFade = (n - 1 - i) / fadeOutSamples;
    }

    const bgGain = clampedLevel * duckGain * globalFade;
    const mixed = vNorm + bed[i] * bgGain;

    const clamped = Math.max(-0.98, Math.min(0.98, mixed));
    out[i] = Math.round(clamped * 32767);
  }

  return encodeWavFromInt16(out, sampleRate, numChannels);
}
