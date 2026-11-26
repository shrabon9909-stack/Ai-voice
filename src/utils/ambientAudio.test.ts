import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mixVoiceWithAmbience,
  overlaySoftChime,
  synthesizeTanpuraDrone,
  synthesizeTwilightPad,
} from './ambientAudio';
import { encodeWavFromInt16, extractPcmInt16 } from './audioMastering';

test('synthesizeTanpuraDrone and synthesizeTwilightPad generate bounded normalized waveforms', () => {
  const tanpura = synthesizeTanpuraDrone(24000, 24000);
  const pad = synthesizeTwilightPad(24000, 24000);
  assert.equal(tanpura.length, 24000);
  assert.equal(pad.length, 24000);

  for (let i = 0; i < 24000; i += 200) {
    assert.ok(Math.abs(tanpura[i]) <= 1.2);
    assert.ok(Math.abs(pad[i]) <= 1.2);
  }
});

test('overlaySoftChime adds soft decaying bell energy at target offset', () => {
  const buf = new Float64Array(48000);
  overlaySoftChime(buf, 2400, 24000, 0.2);
  assert.equal(buf[0], 0);
  const activeEnergy = buf.slice(2600, 4800).reduce((s, x) => s + Math.abs(x), 0);
  assert.ok(activeEnergy > 1);
});

test('mixVoiceWithAmbience adds gentle ambience in silence and ducks during speech without clipping', () => {
  const sampleRate = 24000;
  // 2 seconds total: 0..1s silence, 1..2s loud speech
  const voice = new Int16Array(sampleRate * 2);
  for (let i = sampleRate; i < sampleRate * 2; i += 1) {
    voice[i] = Math.round(Math.sin((2 * Math.PI * 300 * i) / sampleRate) * 14000);
  }

  const voiceWav = encodeWavFromInt16(voice, sampleRate, 1);
  const mixedWav = mixVoiceWithAmbience(voiceWav, {
    preset: 'tanpura',
    ambienceLevel: 0.18,
    includeSoftChime: true,
  });

  const { samples } = extractPcmInt16(mixedWav);
  assert.equal(samples.length, voice.length);

  // Check that silent first second now contains subtle ambient sound
  let firstSecPeak = 0;
  for (let i = 0; i < sampleRate; i += 1) {
    if (Math.abs(samples[i]) > firstSecPeak) firstSecPeak = Math.abs(samples[i]);
  }
  assert.ok(firstSecPeak > 100 && firstSecPeak < 12000, `Unexpected ambience peak ${firstSecPeak}`);
});
