import type { ToneHint } from './voiceDirection';

export interface SrtCue {
  index: number;
  startTimeStr: string;
  endTimeStr: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  text: string;
  toneHint: ToneHint;
}

export interface ParsedSrtResult {
  cues: SrtCue[];
  totalTimelineMs: number;
  errors: string[];
}

export function parseSrtTimestamp(ts: string): number | null {
  const match = ts
    .trim()
    .match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number(match[4].padEnd(3, '0'));
  if (minutes >= 60 || seconds >= 60) return null;
  return ((hours * 3600 + minutes * 60 + seconds) * 1000) + millis;
}

export function formatSrtTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const hours = Math.floor(clamped / 3600000);
  const minutes = Math.floor((clamped % 3600000) / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const millis = clamped % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
    2,
    '0'
  )}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function formatClockMs(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const totalSecs = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function inferCueTone(index: number, total: number, text: string): ToneHint {
  if (index === 0) return 'opening';
  if (index === total - 1) return 'closing';
  const devotionalMoralSignals =
    /(শিক্ষা|মনে রেখো|ভক্তি|ধর্ম|ভগবান|শ্রীকৃষ্ণ|নারায়ণ|শ্রীরাম|মহাদেব|করুণা|ধৈর্য|সত্য|শান্তি|প্রণাম|devotion|dharma|grace)/i;
  if (devotionalMoralSignals.test(text) && index >= Math.floor(total / 2)) {
    return 'moral';
  }
  return 'middle';
}

export function parseSrt(rawSrt: string): ParsedSrtResult {
  const normalized = rawSrt.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { cues: [], totalTimelineMs: 0, errors: [] };
  }

  const blocks = normalized.split(/\n\s*\n+/);
  const rawCues: Array<{
    index: number;
    startTimeStr: string;
    endTimeStr: string;
    startMs: number;
    endMs: number;
    text: string;
  }> = [];
  const errors: string[] = [];

  for (let b = 0; b < blocks.length; b += 1) {
    const lines = blocks[b]
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) continue;

    // Locate the timestamp line (usually line 1 if index present, or line 0 if index omitted)
    const tsLineIdx = lines.findIndex((line) => line.includes('-->'));
    if (tsLineIdx === -1) {
      errors.push(`Block ${b + 1}: Missing "-->" timestamp line.`);
      continue;
    }

    const indexCandidate = tsLineIdx > 0 ? Number(lines[0]) : b + 1;
    const cueIndex = Number.isFinite(indexCandidate) && indexCandidate > 0 ? indexCandidate : b + 1;

    const [startRaw, endRaw] = lines[tsLineIdx].split('-->').map((s) => s.trim());
    const startMs = parseSrtTimestamp(startRaw ?? '');
    const endMs = parseSrtTimestamp(endRaw ?? '');

    if (startMs === null || endMs === null) {
      errors.push(`Cue ${cueIndex}: Invalid SRT timestamp "${lines[tsLineIdx]}".`);
      continue;
    }

    if (endMs <= startMs) {
      errors.push(`Cue ${cueIndex}: End time must be after start time.`);
      continue;
    }

    const text = lines
      .slice(tsLineIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (!text) {
      errors.push(`Cue ${cueIndex}: Subtitle text is empty.`);
      continue;
    }

    rawCues.push({
      index: cueIndex,
      startTimeStr: formatSrtTimestamp(startMs),
      endTimeStr: formatSrtTimestamp(endMs),
      startMs,
      endMs,
      text,
    });
  }

  rawCues.sort((a, b) => a.startMs - b.startMs);

  const cues: SrtCue[] = rawCues.map((c, idx) => ({
    ...c,
    durationMs: c.endMs - c.startMs,
    toneHint: inferCueTone(idx, rawCues.length, c.text),
  }));

  const totalTimelineMs =
    cues.length > 0 ? Math.max(...cues.map((c) => c.endMs)) : 0;

  return { cues, totalTimelineMs, errors };
}

export function paragraphsToSrt(
  paragraphs: Array<{ textBn: string }>,
  wpm = 118
): string {
  let cursorMs = 500;
  const blocks: string[] = [];

  for (let i = 0; i < paragraphs.length; i += 1) {
    const text = paragraphs[i].textBn.trim();
    if (!text) continue;
    const words = text.split(/\s+/).filter(Boolean).length;
    const spokenMs = Math.max(2500, Math.round((words / wpm) * 60 * 1000) + 1200);
    const startMs = cursorMs;
    const endMs = startMs + spokenMs;
    blocks.push(
      `${i + 1}\n${formatSrtTimestamp(startMs)} --> ${formatSrtTimestamp(endMs)}\n${text}`
    );
    cursorMs = endMs + 700;
  }

  return blocks.join('\n\n');
}

export interface TimedCueAudio {
  index: number;
  startMs: number;
  endMs: number;
  wavBytes: Uint8Array;
}

export interface AssembledTimedWav {
  wavBytes: Uint8Array;
  placements: Array<{
    index: number;
    targetStartMs: number;
    actualStartMs: number;
    actualEndMs: number;
    clipDurationMs: number;
  }>;
  totalDurationMs: number;
}

/**
 * Assembles multiple 16-bit mono/stereo PCM WAV clips onto a single silent timeline
 * aligned to SRT startMs offsets, preserving the full spoken audio of each clip
 * without truncating sacred words.
 */
export function assembleTimedWav(items: TimedCueAudio[]): AssembledTimedWav {
  const valid = items
    .filter((item) => item.wavBytes.length > 44)
    .sort((a, b) => a.startMs - b.startMs);

  if (valid.length === 0) {
    return {
      wavBytes: new Uint8Array(0),
      placements: [],
      totalDurationMs: 0,
    };
  }

  const firstHeader = valid[0].wavBytes.slice(0, 44);
  const headerView = new DataView(
    firstHeader.buffer,
    firstHeader.byteOffset,
    firstHeader.byteLength
  );
  const numChannels = headerView.getUint16(22, true) || 1;
  const sampleRate = headerView.getUint32(24, true) || 24000;
  const bitsPerSample = headerView.getUint16(34, true) || 16;
  const blockAlign = Math.max(1, (numChannels * bitsPerSample) / 8);
  const byteRate = sampleRate * blockAlign;

  let cursorBytes = 0;
  const placements: AssembledTimedWav['placements'] = [];
  const pcmChunks: Array<{ offsetBytes: number; pcm: Uint8Array }> = [];

  for (const item of valid) {
    const pcm = item.wavBytes.slice(44);
    const rawTargetBytes = Math.round((item.startMs / 1000) * byteRate);
    // Align to sample frame boundary
    const alignedTargetBytes = rawTargetBytes - (rawTargetBytes % blockAlign);
    const actualStartBytes = Math.max(cursorBytes, alignedTargetBytes);

    pcmChunks.push({ offsetBytes: actualStartBytes, pcm });
    const actualStartMs = Math.round((actualStartBytes / byteRate) * 1000);
    const clipDurationMs = Math.round((pcm.length / byteRate) * 1000);
    const actualEndMs = actualStartMs + clipDurationMs;

    placements.push({
      index: item.index,
      targetStartMs: item.startMs,
      actualStartMs,
      actualEndMs,
      clipDurationMs,
    });

    cursorBytes = actualStartBytes + pcm.length;
  }

  const maxTargetEndMs = Math.max(...valid.map((v) => v.endMs));
  const maxTargetEndBytes =
    Math.round((maxTargetEndMs / 1000) * byteRate) -
    (Math.round((maxTargetEndMs / 1000) * byteRate) % blockAlign);

  // Add subtle 500ms peaceful tail silence
  const tailSilenceBytes = Math.round(0.5 * byteRate) - (Math.round(0.5 * byteRate) % blockAlign);
  const totalPcmLength = Math.max(cursorBytes, maxTargetEndBytes) + tailSilenceBytes;

  const out = new Uint8Array(44 + totalPcmLength);
  out.set(firstHeader, 0);

  for (const chunk of pcmChunks) {
    out.set(chunk.pcm, 44 + chunk.offsetBytes);
  }

  const outView = new DataView(out.buffer, out.byteOffset, out.byteLength);
  outView.setUint32(4, 36 + totalPcmLength, true);
  outView.setUint32(40, totalPcmLength, true);

  return {
    wavBytes: out,
    placements,
    totalDurationMs: Math.round((totalPcmLength / byteRate) * 1000),
  };
}
