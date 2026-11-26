export type ToneHint = 'opening' | 'middle' | 'moral' | 'closing';

export interface VoiceDirectionSpec {
  role: string;
  gender: string;
  timbre: string;
  pitch: string;
  paceRangeWpm: [number, number];
  defaultWpm: number;
  energy: string;
  emotion: string;
  pronunciation: string;
  respect: string;
  punctuationCues: {
    ellipsis: string;
    comma: string;
    period: string;
  };
  doRules: string[];
  doNotRules: string[];
  ending: string;
}

export const VOICE_DIRECTION_SPEC: VoiceDirectionSpec = {
  role: 'Warm, reverent female narrator for Hindu faith-based storytelling — like a trusted elder sister or caring grandmother telling a sacred Puranic or devotional story at twilight.',
  gender: 'Female',
  timbre: 'Soft, warm, slightly husky, and soothing. Smooth and breathy at the edges, never sharp or nasal.',
  pitch: 'Medium-low, steady, with gentle natural variation.',
  paceRangeWpm: [110, 125],
  defaultWpm: 118,
  energy: 'Calm and intimate. Never theatrical or comedic.',
  emotion: 'Compassionate, hopeful, and humble. Conveyed through softness and slight pauses, never loudness.',
  pronunciation: 'Clear, respectful, standard Bengali-Hindu pronunciation for Sanskrit shlokas, deity names, and Sanatan terms (ওঁ, শ্রীকৃষ্ণ, নারায়ণ, শ্রীরাম, মহাদেব, ভক্তি, ধর্ম, প্রণাম) with consistent naming.',
  respect: 'Speak of Bhagavan, Avatars, Deities, Rishis, and sacred scriptures with deep reverence. Narrator voice only — never voice the Supreme Being or deities in a dramatic character voice.',
  punctuationCues: {
    ellipsis: '"..." signals a reflective pause (~0.8s) after sacred names, mantras, and key moments.',
    comma: '"," signals a short gentle breath (~0.25s).',
    period: '"." or "।" signals a complete thought followed by brief silence (~0.45s).',
  },
  doRules: [
    'Begin each video story with a soft, welcoming devotional tone.',
    'Slow down slightly at Gita/Puranic moral lessons and emotional peaks.',
    'Speak each sentence as a complete, gentle thought.',
    'Keep the same voice, pace, and warmth from start to finish.',
  ],
  doNotRules: [
    'Do not add background music cues, sound effects, or dramatic shouting.',
    'Do not rush through the ending.',
    'Do not use sarcasm, humor, or a playful tone.',
    'Do not use a sing-song or childish voice.',
    'Do not add commentary or words that are not in the script.',
  ],
  ending: 'Close each video narration with a calm, peaceful pause. Never add a sales-style call to action.',
};

export interface ScriptSegment {
  id: string;
  text: string;
  toneHint: ToneHint;
  wordCount: number;
  estimatedSeconds: number;
}

export interface GuardrailFinding {
  id: string;
  severity: 'warning' | 'notice';
  rule: string;
  message: string;
  snippet?: string;
}

export interface ScriptAnalysis {
  wordCount: number;
  paragraphCount: number;
  reflectivePauses: number;
  shortBreaths: number;
  completeThoughts: number;
  estimatedSeconds: number;
  formattedDuration: string;
  targetWpm: number;
  segments: ScriptSegment[];
  findings: GuardrailFinding[];
  isCompliant: boolean;
}

export function countWords(text: string): number {
  const cleaned = text
    .replace(/\.\.\.|…/g, ' ')
    .replace(/[.,।!?;:"'()\[\]{}—–-]/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function formatDurationMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function countPunctuationCues(text: string): {
  reflectivePauses: number;
  shortBreaths: number;
  completeThoughts: number;
} {
  const ellipsisMatches = text.match(/\.\.\.|…/g) ?? [];
  const reflectivePauses = ellipsisMatches.length;

  const withoutEllipsis = text.replace(/\.\.\.|…/g, '');
  const commaMatches = withoutEllipsis.match(/,/g) ?? [];
  const periodMatches = withoutEllipsis.match(/[.।]/g) ?? [];

  return {
    reflectivePauses,
    shortBreaths: commaMatches.length,
    completeThoughts: periodMatches.length,
  };
}

export function inferParagraphTone(
  index: number,
  total: number,
  text: string
): ToneHint {
  if (index === 0) return 'opening';
  if (index === total - 1) return 'closing';
  const moralSignals =
    /(শিক্ষা|মনে রেখো|ভক্তি|ধর্ম|ভগবান|শ্রীকৃষ্ণ|নারায়ণ|শ্রীরাম|মহাদেব|করুণা|ধৈর্য|সত্য|শান্তি|remember|lesson|devotion|dharma|grace|compassion)/i;
  if (moralSignals.test(text) && index >= Math.floor(total / 2)) {
    return 'moral';
  }
  return 'middle';
}

export function lintVoiceDirection(script: string): GuardrailFinding[] {
  const findings: GuardrailFinding[] = [];
  const trimmed = script.trim();

  if (!trimmed) {
    return findings;
  }

  const sfxMatch = trimmed.match(/(\[[^\]]+\]|<[^>\s]+>|\((?:sfx|music|sound|laugh|gasp|applause|shankh|bell)[^)]*\))/i);
  if (sfxMatch) {
    findings.push({
      id: 'no-sfx-cues',
      severity: 'warning',
      rule: 'No Music Cues or Sound Effects',
      message: 'Remove bracketed sound effects, music directions, or vocal tags from the narration script.',
      snippet: sfxMatch[0],
    });
  }

  const exclamationMatch = trimmed.match(/[!！]+/);
  if (exclamationMatch) {
    findings.push({
      id: 'no-shouting',
      severity: 'warning',
      rule: 'Calm & Intimate Energy',
      message: 'Replace exclamation marks with gentle "।" periods or "..." pauses to avoid dramatic shouting.',
      snippet: exclamationMatch[0],
    });
  }

  const allCapsMatch = trimmed.match(/\b[A-Z]{4,}\b/);
  if (allCapsMatch) {
    findings.push({
      id: 'no-all-caps',
      severity: 'warning',
      rule: 'Soft Devotional Delivery',
      message: 'Avoid all-caps emphasis; let softness and slight pauses carry the emotion.',
      snippet: allCapsMatch[0],
    });
  }

  const ctaPattern =
    /(subscribe|like and share|follow us|click the link|buy now|সাবস্ক্রাইব|শেয়ার করুন|লাইক দিন|ফলো করুন)/i;
  const ctaMatch = trimmed.match(ctaPattern);
  if (ctaMatch) {
    findings.push({
      id: 'no-sales-cta',
      severity: 'warning',
      rule: 'Peaceful Closing',
      message: 'Close with a calm, peaceful pause without promotional or sales-style calls to action.',
      snippet: ctaMatch[0],
    });
  }

  const speakerLabelMatch = trimmed.match(/^[A-Za-zঅ-হ]{2,20}:\s+/m);
  if (speakerLabelMatch) {
    findings.push({
      id: 'narrator-only',
      severity: 'warning',
      rule: 'Narrator Voice Only',
      message: 'Keep the script in continuous narration without character-voice speaker labels.',
      snippet: speakerLabelMatch[0].trim(),
    });
  }

  const cues = countPunctuationCues(trimmed);
  if (countWords(trimmed) >= 25 && cues.reflectivePauses === 0) {
    findings.push({
      id: 'add-reflective-pauses',
      severity: 'notice',
      rule: 'Reflective Pauses ("...")',
      message: 'Consider adding "..." after sacred names, mantras, or key devotional moments for unhurried reflection.',
    });
  }

  return findings;
}

export function analyzeNarrationScript(
  script: string,
  targetWpm: number = VOICE_DIRECTION_SPEC.defaultWpm
): ScriptAnalysis {
  const safeWpm = Math.min(125, Math.max(110, Math.round(targetWpm)));
  const rawParagraphs = script
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const segments: ScriptSegment[] = rawParagraphs.map((text, index) => {
    const words = countWords(text);
    const cues = countPunctuationCues(text);
    const baseSpeechSec = (words / safeWpm) * 60;
    const pauseSec =
      cues.reflectivePauses * 0.8 +
      cues.shortBreaths * 0.25 +
      cues.completeThoughts * 0.45;
    const toneHint = inferParagraphTone(index, rawParagraphs.length, text);
    const toneMultiplier = toneHint === 'moral' || toneHint === 'closing' ? 1.08 : 1.0;

    return {
      id: `seg-${index + 1}`,
      text,
      toneHint,
      wordCount: words,
      estimatedSeconds: Math.max(1, Math.round((baseSpeechSec + pauseSec) * toneMultiplier)),
    };
  });

  const wordCount = segments.reduce((sum, s) => sum + s.wordCount, 0);
  const cues = countPunctuationCues(script);
  const estimatedSeconds = segments.reduce((sum, s) => sum + s.estimatedSeconds, 0);
  const findings = lintVoiceDirection(script);
  const hasWarnings = findings.some((f) => f.severity === 'warning');

  return {
    wordCount,
    paragraphCount: segments.length,
    reflectivePauses: cues.reflectivePauses,
    shortBreaths: cues.shortBreaths,
    completeThoughts: cues.completeThoughts,
    estimatedSeconds,
    formattedDuration: formatDurationMmSs(estimatedSeconds),
    targetWpm: safeWpm,
    segments,
    findings,
    isCompliant: !hasWarnings && wordCount > 0,
  };
}

export function buildTtsStyleDirective(
  toneHint: ToneHint = 'middle',
  paceWpm: number = 118
): string {
  const clampedWpm = Math.min(125, Math.max(110, Math.round(paceWpm)));
  const segmentNuance: Record<ToneHint, string> = {
    opening: 'Begin with a soft, welcoming, unhurried devotional warmth.',
    middle: 'Maintain calm, intimate, steady storytelling with respectful pauses.',
    moral: 'Slow down slightly for gentle spiritual reflection, keeping warmth and humility.',
    closing: 'Close peacefully with soft tenderness and a calm lingering pause at the end.',
  };

  return [
    'Warm, reverent female narrator telling a Hindu faith-based devotional story like a caring elder sister or grandmother.',
    'Soft, slightly husky, soothing timbre; smooth and breathy at the edges, never sharp or nasal.',
    `Medium-low steady pitch, unhurried pace (~${clampedWpm} WPM).`,
    'Clear, respectful standard Bengali-Hindu pronunciation for Sanskrit mantras, deity names, and sacred Sanatan terms.',
    'Narrator voice only; never dramatize, act out, or shout; honor "..." as a reflective pause, "," as a soft breath, and "." or "।" as a gentle pause.',
    segmentNuance[toneHint],
  ].join(' ');
}

export function concatWavBuffers(wavBuffers: Uint8Array[]): Uint8Array {
  const valid = wavBuffers.filter((buf) => buf.length > 44);
  if (valid.length === 0) {
    return new Uint8Array(0);
  }
  if (valid.length === 1) {
    return valid[0];
  }

  const header = valid[0].slice(0, 44);
  const pcmParts = valid.map((buf) => buf.slice(44));
  const totalPcmLength = pcmParts.reduce((sum, part) => sum + part.length, 0);

  const merged = new Uint8Array(44 + totalPcmLength);
  merged.set(header, 0);

  let offset = 44;
  for (const part of pcmParts) {
    merged.set(part, offset);
    offset += part.length;
  }

  const view = new DataView(merged.buffer, merged.byteOffset, merged.byteLength);
  view.setUint32(4, 36 + totalPcmLength, true);
  view.setUint32(40, totalPcmLength, true);

  return merged;
}
