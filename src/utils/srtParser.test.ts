import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleTimedWav,
  formatSrtTimestamp,
  parseSrt,
  parseSrtTimestamp,
} from './srtParser';

test('parseSrtTimestamp and formatSrtTimestamp round-trip accurately', () => {
  const ms = parseSrtTimestamp('00:01:23,450');
  assert.equal(ms, 83450);
  assert.equal(formatSrtTimestamp(ms!), '00:01:23,450');
  assert.equal(parseSrtTimestamp('bad-ts'), null);
});

test('parseSrt parses Bengali Hindu devotional SRT blocks cleanly', () => {
  const sampleSrt = `1
00:00:00,500 --> 00:00:05,500
ওঁ নমো ভগবতে বাসুদেবায়... সন্ধ্যা নামলে প্রদীপের আলোয় শুরু হয় ভক্তির গল্প।

2
00:00:06,200 --> 00:00:12,000
মনে রেখো, ভগবান শ্রীকৃষ্ণ ভক্তের অহংকার নয়... শুধু ভালোবাসা দেখেন।`;

  const parsed = parseSrt(sampleSrt);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.cues.length, 2);
  assert.equal(parsed.cues[0].startMs, 500);
  assert.equal(parsed.cues[0].endMs, 5500);
  assert.equal(parsed.cues[0].toneHint, 'opening');
  assert.equal(parsed.cues[1].toneHint, 'closing');
  assert.equal(parsed.totalTimelineMs, 12000);
});

test('parseSrt reports malformed cue errors without crashing', () => {
  const badSrt = `1
00:00:10,000 --> 00:00:05,000
End before start`;

  const parsed = parseSrt(badSrt);
  assert.equal(parsed.cues.length, 0);
  assert.equal(parsed.errors.length, 1);
});

test('assembleTimedWav places PCM payloads at exact SRT millisecond offsets with silence padding', () => {
  const make24kMonoWav = (pcmBytes: number[]): Uint8Array => {
    const buf = new Uint8Array(44 + pcmBytes.length);
    buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
    const view = new DataView(buf.buffer);
    view.setUint32(4, 36 + pcmBytes.length, true);
    buf.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, 24000, true); // 24kHz -> 48000 bytes/sec
    view.setUint16(34, 16, true); // 16-bit
    view.setUint32(40, pcmBytes.length, true);
    buf.set(pcmBytes, 44);
    return buf;
  };

  // Cue 1 at 1000ms (offset 48000 bytes), Cue 2 at 2000ms (offset 96000 bytes)
  const wav1 = make24kMonoWav([11, 22, 33, 44]);
  const wav2 = make24kMonoWav([55, 66, 77, 88]);

  const assembled = assembleTimedWav([
    { index: 1, startMs: 1000, endMs: 1500, wavBytes: wav1 },
    { index: 2, startMs: 2000, endMs: 2500, wavBytes: wav2 },
  ]);

  assert.equal(assembled.placements.length, 2);
  assert.equal(assembled.placements[0].actualStartMs, 1000);
  assert.equal(assembled.placements[1].actualStartMs, 2000);
  // Check leading silence at byte 44..44+47999 and cue 1 bytes at 44+48000
  assert.equal(assembled.wavBytes[44], 0);
  assert.deepEqual(
    Array.from(assembled.wavBytes.slice(44 + 48000, 44 + 48004)),
    [11, 22, 33, 44]
  );
  assert.deepEqual(
    Array.from(assembled.wavBytes.slice(44 + 96000, 44 + 96004)),
    [55, 66, 77, 88]
  );
});
