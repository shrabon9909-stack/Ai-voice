import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeNarrationScript,
  buildTtsStyleDirective,
  concatWavBuffers,
  countPunctuationCues,
  countWords,
  formatDurationMmSs,
  lintVoiceDirection,
} from './voiceDirection';

test('countWords handles Bengali and English prose with ellipses cleanly', () => {
  const sample = 'এক শান্ত সন্ধ্যায়... শ্রীকৃষ্ণের নাম স্মরণ করে, প্রদীপ জ্বালানো হলো।';
  assert.equal(countWords(sample), 10);
  assert.equal(countWords('Peaceful... twilight devotion, full of grace.'), 6);
  assert.equal(countWords('   '), 0);
});

test('countPunctuationCues distinguishes ellipses from single periods and Bengali dari', () => {
  const sample = 'শ্রীকৃষ্ণ... তিনি ভক্তের হৃদয়ে থাকেন, করুণার সাথে। সন্ধ্যা নেমে এল.';
  const cues = countPunctuationCues(sample);
  assert.equal(cues.reflectivePauses, 1);
  assert.equal(cues.shortBreaths, 1);
  assert.equal(cues.completeThoughts, 2);
});

test('lintVoiceDirection catches SFX cues, shouting, sales CTAs, and speaker labels', () => {
  const nonCompliant =
    'Narrator: (shankh) ভগবান আমাদের সহায় হোন! Subscribe to our channel now.';
  const findings = lintVoiceDirection(nonCompliant);
  const rules = findings.map((f) => f.id);
  assert.ok(rules.includes('no-sfx-cues'));
  assert.ok(rules.includes('no-shouting'));
  assert.ok(rules.includes('no-sales-cta'));
  assert.ok(rules.includes('narrator-only'));
});

test('analyzeNarrationScript passes clean Hindu devotional Bengali script and computes duration', () => {
  const cleanScript = [
    'সন্ধ্যার নীরবতায়... প্রদীপের আলোয় একটি শান্ত ভক্তির গল্প শুরু হয়, ধীরে ধীরে।',
    'মনে রেখো, ভক্তি আর নম্রতাই ভগবান নারায়ণের কৃপা লাভের সহজ পথ... তাই হৃদয়কে শান্ত রাখো।',
  ].join('\n\n');

  const analysis = analyzeNarrationScript(cleanScript, 118);
  assert.equal(analysis.paragraphCount, 2);
  assert.equal(analysis.isCompliant, true);
  assert.equal(analysis.segments[0].toneHint, 'opening');
  assert.equal(analysis.segments[1].toneHint, 'closing');
  assert.ok(analysis.estimatedSeconds >= 10);
  assert.match(analysis.formattedDuration, /^\d{2}:\d{2}$/);
});

test('formatDurationMmSs formats seconds accurately', () => {
  assert.equal(formatDurationMmSs(0), '00:00');
  assert.equal(formatDurationMmSs(75), '01:15');
  assert.equal(formatDurationMmSs(210), '03:30');
});

test('buildTtsStyleDirective stays within 110-125 WPM and preserves Hindu devotional pronunciation', () => {
  const style = buildTtsStyleDirective('moral', 140);
  assert.ok(style.includes('125 WPM'));
  assert.ok(style.includes('Narrator voice only'));
  assert.ok(style.includes('Bengali-Hindu pronunciation'));
  assert.ok(style.includes('Slow down slightly'));
});

test('concatWavBuffers merges multiple WAV payloads and updates RIFF/data headers', () => {
  const makeFakeWav = (pcmBytes: number[]): Uint8Array => {
    const buf = new Uint8Array(44 + pcmBytes.length);
    buf.set([0x52, 0x49, 0x46, 0x46], 0);
    const view = new DataView(buf.buffer);
    view.setUint32(4, 36 + pcmBytes.length, true);
    buf.set([0x57, 0x41, 0x56, 0x45], 8);
    view.setUint32(40, pcmBytes.length, true);
    buf.set(pcmBytes, 44);
    return buf;
  };

  const wav1 = makeFakeWav([1, 2, 3, 4]);
  const wav2 = makeFakeWav([5, 6, 7, 8, 9, 10]);
  const merged = concatWavBuffers([wav1, wav2]);

  assert.equal(merged.length, 44 + 10);
  const mergedView = new DataView(merged.buffer, merged.byteOffset, merged.byteLength);
  assert.equal(mergedView.getUint32(4, true), 36 + 10);
  assert.equal(mergedView.getUint32(40, true), 10);
  assert.deepEqual(Array.from(merged.slice(44)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
