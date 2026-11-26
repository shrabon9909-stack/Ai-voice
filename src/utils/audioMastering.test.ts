import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeWavFromInt16,
  extractPcmInt16,
  masterVoicePcm,
  masterWavBuffer,
  sanitizeSrtSpeechText,
  splitWavIntoCueClips,
} from './audioMastering';

test('sanitizeSrtSpeechText strips HTML and ASS tags cleanly', () => {
  const raw = '{\\an8}<i>ওঁ শান্তি...</i>   ভগবানের নাম স্মরণ করো।';
  assert.equal(sanitizeSrtSpeechText(raw), 'ওঁ শান্তি... ভগবানের নাম স্মরণ করো।');
});

test('masterVoicePcm removes DC offset, normalizes quiet speech, and prevents clipping', () => {
  const sampleRate = 24000;
  const len = 4800; // 200ms
  const noisyQuiet = new Int16Array(len);
  for (let i = 0; i < len; i += 1) {
    // Quiet 440Hz tone + large +2500 DC offset
    const tone = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 900;
    noisyQuiet[i] = Math.round(2500 + tone);
  }

  const mastered = masterVoicePcm(noisyQuiet, sampleRate);
  assert.equal(mastered.length, len);

  // Mean (DC offset) should be near 0
  let sum = 0;
  let maxAbs = 0;
  for (let i = 0; i < len; i += 1) {
    sum += mastered[i];
    if (Math.abs(mastered[i]) > maxAbs) maxAbs = Math.abs(mastered[i]);
  }
  const mean = Math.abs(sum / len);
  assert.ok(mean < 120, `Expected DC offset near 0, got ${mean}`);
  assert.ok(maxAbs > 1500, `Expected quiet voice boosted cleanly, got peak ${maxAbs}`);
  assert.ok(maxAbs <= 32767, 'Must never clip beyond 16-bit signed range');
  // Edge fade-in/out starts/ends at 0
  assert.equal(mastered[0], 0);
  assert.equal(mastered[len - 1], 0);
});

test('masterWavBuffer preserves valid WAV header and sample length', () => {
  const samples = new Int16Array(2400);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = Math.round(Math.sin((2 * Math.PI * 300 * i) / 24000) * 6000);
  }
  const rawWav = encodeWavFromInt16(samples, 24000, 1);
  const outWav = masterWavBuffer(rawWav);
  const extracted = extractPcmInt16(outWav);
  assert.equal(extracted.sampleRate, 24000);
  assert.equal(extracted.samples.length, 2400);
});

test('splitWavIntoCueClips splits multi-cue audio at inter-cue silence valleys cleanly', () => {
  const sr = 24000;
  // 3 active bursts separated by 500ms silence gaps:
  // [1.0s tone] [0.5s silence] [1.2s tone] [0.5s silence] [0.9s tone]
  const seg1Len = sr * 1.0;
  const gap1Len = sr * 0.5;
  const seg2Len = sr * 1.2;
  const gap2Len = sr * 0.5;
  const seg3Len = sr * 0.9;
  const total = seg1Len + gap1Len + seg2Len + gap2Len + seg3Len;
  const buf = new Int16Array(total);

  const fillTone = (offset: number, len: number, freq: number) => {
    for (let i = 0; i < len; i += 1) {
      buf[offset + i] = Math.round(Math.sin((2 * Math.PI * freq * i) / sr) * 9000);
    }
  };

  fillTone(0, seg1Len, 220);
  fillTone(seg1Len + gap1Len, seg2Len, 330);
  fillTone(seg1Len + gap1Len + seg2Len + gap2Len, seg3Len, 440);

  const combinedWav = encodeWavFromInt16(buf, sr, 1);
  const clips = splitWavIntoCueClips(combinedWav, [
    'প্রথম বাক্যের ভক্তি কথা।',
    'দ্বিতীয় বাক্যের দীর্ঘ ভক্তি কথা এখানে আছে।',
    'তৃতীয় বাক্যের শান্তি।',
  ]);

  assert.equal(clips.length, 3);
  const c1 = extractPcmInt16(clips[0]).samples;
  const c2 = extractPcmInt16(clips[1]).samples;
  const c3 = extractPcmInt16(clips[2]).samples;

  // Each clip should closely preserve its spoken segment duration without dropping audio
  assert.ok(c1.length >= sr * 0.85 && c1.length <= sr * 1.25, `c1 length: ${c1.length}`);
  assert.ok(c2.length >= sr * 1.05 && c2.length <= sr * 1.45, `c2 length: ${c2.length}`);
  assert.ok(c3.length >= sr * 0.75 && c3.length <= sr * 1.15, `c3 length: ${c3.length}`);
});
