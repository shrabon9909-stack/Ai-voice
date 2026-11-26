/**
 * Pure PCM audio clarity, mastering, and SRT text sanitization utilities
 * for 16-bit signed little-endian PCM WAV streams (24kHz mono default).
 */

export interface ClarityOptions {
  enableMastering?: boolean;
  targetRmsDbfs?: number; // default -18 dBFS
  presenceBoostDb?: number; // default +2.5 dB around 3.2 kHz
}

export function sanitizeSrtSpeechText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ') // strip HTML tags like <i>, <b>
    .replace(/\{[^}]+\}/g, ' ') // strip ASS/SSA override tags like {\an8}
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPcmInt16(wavBytes: Uint8Array): {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  samples: Int16Array;
  header: Uint8Array;
} {
  if (wavBytes.length <= 44) {
    return {
      sampleRate: 24000,
      numChannels: 1,
      bitsPerSample: 16,
      samples: new Int16Array(0),
      header: wavBytes.slice(0, Math.min(44, wavBytes.length)),
    };
  }

  const header = wavBytes.slice(0, 44);
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const numChannels = view.getUint16(22, true) || 1;
  const sampleRate = view.getUint32(24, true) || 24000;
  const bitsPerSample = view.getUint16(34, true) || 16;

  const pcmByteLen = wavBytes.length - 44;
  const sampleCount = Math.floor(pcmByteLen / 2);
  const samples = new Int16Array(sampleCount);
  const dataView = new DataView(wavBytes.buffer, wavBytes.byteOffset + 44, sampleCount * 2);
  for (let i = 0; i < sampleCount; i += 1) {
    samples[i] = dataView.getInt16(i * 2, true);
  }

  return { sampleRate, numChannels, bitsPerSample, samples, header };
}

export function encodeWavFromInt16(
  samples: Int16Array,
  sampleRate = 24000,
  numChannels = 1
): Uint8Array {
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = samples.length * 2;
  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);

  // RIFF header
  out.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  view.setUint32(4, 36 + dataSize, true);
  out.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"
  // fmt subchunk
  out.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt "
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // data subchunk
  out.set([0x64, 0x61, 0x74, 0x61], 36); // "data"
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(44 + i * 2, samples[i], true);
  }

  return out;
}

/**
 * Applies DC offset removal, gentle 85Hz high-pass rumble cut,
 * 3.2kHz vocal clarity presence shelf, RMS loudness leveling,
 * smooth 12ms edge fades, and soft peak limiting to prevent clipping.
 */
export function masterVoicePcm(
  inputSamples: Int16Array,
  sampleRate = 24000,
  options: ClarityOptions = {}
): Int16Array {
  if (inputSamples.length === 0) return new Int16Array(0);
  if (options.enableMastering === false) {
    return new Int16Array(inputSamples);
  }

  const n = inputSamples.length;
  const floatBuf = new Float64Array(n);

  // 1. Convert to [-1, 1] and remove DC offset
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const v = inputSamples[i] / 32768;
    floatBuf[i] = v;
    sum += v;
  }
  const mean = sum / n;
  for (let i = 0; i < n; i += 1) {
    floatBuf[i] -= mean;
  }

  // 2. First-order 85Hz high-pass filter to remove low-end mud
  const rcHp = 1 / (2 * Math.PI * 85);
  const dt = 1 / sampleRate;
  const alphaHp = rcHp / (rcHp + dt);
  let prevIn = 0;
  let prevHp = 0;
  for (let i = 0; i < n; i += 1) {
    const curr = floatBuf[i];
    const hp = alphaHp * (prevHp + curr - prevIn);
    prevIn = curr;
    prevHp = hp;
    floatBuf[i] = hp;
  }

  // 3. Gentle high-shelf presence clarity (~3.2 kHz boost for crisp Bengali consonants)
  const presenceDb = options.presenceBoostDb ?? 2.4;
  const shelfGain = Math.pow(10, presenceDb / 20) - 1;
  const rcLp = 1 / (2 * Math.PI * 3200);
  const alphaLp = dt / (rcLp + dt);
  let lpState = 0;
  for (let i = 0; i < n; i += 1) {
    const x = floatBuf[i];
    lpState = lpState + alphaLp * (x - lpState);
    const highBand = x - lpState;
    floatBuf[i] = x + highBand * shelfGain;
  }

  // 4. Active-speech RMS normalization (ignoring silent frames below -45 dBFS)
  let activeSumSq = 0;
  let activeCount = 0;
  const silenceThreshold = 0.0056; // ~ -45 dBFS
  for (let i = 0; i < n; i += 1) {
    const v = floatBuf[i];
    if (Math.abs(v) > silenceThreshold) {
      activeSumSq += v * v;
      activeCount += 1;
    }
  }

  const targetRms = Math.pow(10, (options.targetRmsDbfs ?? -17.5) / 20);
  let gain = 1.0;
  if (activeCount > 0) {
    const currentRms = Math.sqrt(activeSumSq / activeCount);
    if (currentRms > 1e-5) {
      gain = Math.min(3.2, Math.max(0.5, targetRms / currentRms));
    }
  }

  // 5. Apply smooth 12ms fade-in/fade-out and soft knee limiter at 0.89 (-1 dBFS)
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.012), Math.floor(n / 4));
  const out = new Int16Array(n);
  const limitCeiling = 0.89;

  for (let i = 0; i < n; i += 1) {
    let env = 1.0;
    if (fadeSamples > 0) {
      if (i < fadeSamples) {
        env = i / fadeSamples;
      } else if (i >= n - fadeSamples) {
        env = (n - 1 - i) / fadeSamples;
      }
    }

    let sample = floatBuf[i] * gain * env;
    // Soft saturation limiter above ceiling
    if (Math.abs(sample) > limitCeiling) {
      const sign = sample < 0 ? -1 : 1;
      const excess = Math.abs(sample) - limitCeiling;
      sample = sign * (limitCeiling + Math.tanh(excess * 2) * (0.98 - limitCeiling));
    }

    const intVal = Math.max(-32767, Math.min(32767, Math.round(sample * 32767)));
    out[i] = intVal;
  }

  return out;
}

export function masterWavBuffer(
  wavBytes: Uint8Array,
  options: ClarityOptions = {}
): Uint8Array {
  const { sampleRate, numChannels, samples } = extractPcmInt16(wavBytes);
  if (samples.length === 0) return wavBytes;
  const mastered = masterVoicePcm(samples, sampleRate, options);
  return encodeWavFromInt16(mastered, sampleRate, numChannels);
}

function trimSilenceEdges(
  samples: Int16Array,
  sampleRate: number,
  numChannels: number
): Int16Array {
  if (samples.length === 0) return samples;
  const totalFrames = Math.floor(samples.length / numChannels);
  const padFrames = Math.floor(sampleRate * 0.045);
  const threshold = Math.round(0.008 * 32768);

  let firstActive = -1;
  let lastActive = -1;
  for (let f = 0; f < totalFrames; f += 1) {
    let peak = 0;
    for (let ch = 0; ch < numChannels; ch += 1) {
      const v = Math.abs(samples[f * numChannels + ch]);
      if (v > peak) peak = v;
    }
    if (peak >= threshold) {
      if (firstActive === -1) firstActive = f;
      lastActive = f;
    }
  }

  if (firstActive === -1) {
    return samples;
  }

  const startFrame = Math.max(0, firstActive - padFrames);
  const endFrame = Math.min(totalFrames, lastActive + padFrames + 1);
  return samples.slice(startFrame * numChannels, endFrame * numChannels);
}

/**
 * Splits a single consolidated TTS WAV output into N cue WAV buffers by locating
 * the lowest-energy silence valleys near the proportional character offsets of cueTexts.
 * Snaps every split point to a zero-crossing so no clicks are introduced.
 */
export function splitWavIntoCueClips(
  wavBytes: Uint8Array,
  cueTexts: string[]
): Uint8Array[] {
  if (cueTexts.length <= 1) {
    return [wavBytes];
  }

  const { sampleRate, numChannels, samples } = extractPcmInt16(wavBytes);
  const totalAudioFrames = Math.floor(samples.length / numChannels);
  if (totalAudioFrames < sampleRate * 0.4) {
    return cueTexts.map(() => wavBytes);
  }

  // 10ms hop frames for energy envelope
  const hopFrames = Math.max(1, Math.floor(sampleRate * 0.01));
  const envCount = Math.max(1, Math.floor(totalAudioFrames / hopFrames));
  const envRms = new Float64Array(envCount);

  for (let e = 0; e < envCount; e += 1) {
    const startF = e * hopFrames;
    const endF = Math.min(totalAudioFrames, startF + hopFrames * 2);
    let sumSq = 0;
    let count = 0;
    for (let f = startF; f < endF; f += 1) {
      const s = samples[f * numChannels] / 32768;
      sumSq += s * s;
      count += 1;
    }
    envRms[e] = count > 0 ? Math.sqrt(sumSq / count) : 0;
  }

  // Detect active speech envelope bounds
  const speechThresh = 0.012;
  let firstSpeechEnv = 0;
  let lastSpeechEnv = envCount - 1;
  for (let e = 0; e < envCount; e += 1) {
    if (envRms[e] >= speechThresh) {
      firstSpeechEnv = e;
      break;
    }
  }
  for (let e = envCount - 1; e >= firstSpeechEnv; e -= 1) {
    if (envRms[e] >= speechThresh) {
      lastSpeechEnv = e;
      break;
    }
  }
  const activeEnvSpan = Math.max(cueTexts.length * 4, lastSpeechEnv - firstSpeechEnv);

  // Median non-zero RMS for tie-breaking penalty scale
  const sortedRms = Array.from(envRms).sort((a, b) => a - b);
  const medianRms = sortedRms[Math.floor(sortedRms.length * 0.5)] || 0.05;

  // Weight each cue by spoken character count
  const weights = cueTexts.map((t) => Math.max(4, sanitizeSrtSpeechText(t).replace(/\s+/g, '').length));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  const smoothHalfRadius = 5; // +-50ms (110ms window)
  const minSliceEnv = Math.max(15, Math.floor(0.25 * (activeEnvSpan / cueTexts.length)));
  const searchRadiusEnv = Math.max(90, Math.floor(0.38 * (activeEnvSpan / cueTexts.length)));

  const splitSamples: number[] = [0];
  let prevSplitEnv = firstSpeechEnv;
  let cumWeight = 0;

  for (let k = 0; k < cueTexts.length - 1; k += 1) {
    cumWeight += weights[k];
    const targetFraction = cumWeight / totalWeight;
    const expectedEnv = firstSpeechEnv + Math.round(targetFraction * activeEnvSpan);

    const remainingCues = cueTexts.length - 1 - k;
    const minEnv = Math.min(lastSpeechEnv - remainingCues * 5, prevSplitEnv + minSliceEnv);
    const maxEnv = Math.max(minEnv, lastSpeechEnv - remainingCues * minSliceEnv);

    const winStart = Math.max(minEnv, expectedEnv - searchRadiusEnv);
    const winEnd = Math.min(maxEnv, expectedEnv + searchRadiusEnv);

    let bestEnv = Math.min(maxEnv, Math.max(minEnv, expectedEnv));
    let bestScore = Number.POSITIVE_INFINITY;

    for (let e = winStart; e <= winEnd; e += 1) {
      let localSum = 0;
      let localCount = 0;
      for (let d = -smoothHalfRadius; d <= smoothHalfRadius; d += 1) {
        const idx = e + d;
        if (idx >= 0 && idx < envCount) {
          localSum += envRms[idx];
          localCount += 1;
        }
      }
      const localAvg = localCount > 0 ? localSum / localCount : envRms[e];
      const normDist = Math.abs(e - expectedEnv) / Math.max(1, searchRadiusEnv);
      const score = localAvg + normDist * medianRms * 0.18;
      if (score < bestScore) {
        bestScore = score;
        bestEnv = e;
      }
    }

    prevSplitEnv = bestEnv;
    const rawFrame = Math.min(totalAudioFrames - 1, Math.max(0, bestEnv * hopFrames));

    // Snap split frame to lowest-amplitude sample / zero crossing within +-5ms
    const snapRadius = Math.floor(sampleRate * 0.005);
    let zeroFrame = rawFrame;
    let lowestAbs = Math.abs(samples[rawFrame * numChannels]);
    for (
      let f = Math.max(1, rawFrame - snapRadius);
      f < Math.min(totalAudioFrames - 1, rawFrame + snapRadius);
      f += 1
    ) {
      const a = Math.abs(samples[f * numChannels]);
      if (a < lowestAbs) {
        lowestAbs = a;
        zeroFrame = f;
      }
    }

    splitSamples.push(zeroFrame * numChannels);
  }
  splitSamples.push(samples.length);

  const clips: Uint8Array[] = [];
  for (let i = 0; i < cueTexts.length; i += 1) {
    const startIdx = splitSamples[i];
    const endIdx = Math.max(startIdx, splitSamples[i + 1]);
    const slice = trimSilenceEdges(samples.slice(startIdx, endIdx), sampleRate, numChannels);
    clips.push(encodeWavFromInt16(slice.length > 0 ? slice : samples.slice(startIdx, endIdx), sampleRate, numChannels));
  }

  return clips;
}

