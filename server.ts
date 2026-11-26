import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildTtsStyleDirective,
  concatWavBuffers,
  type ToneHint,
} from './src/utils/voiceDirection.ts';
import { assembleTimedWav, paragraphsToSrt } from './src/utils/srtParser.ts';
import {
  masterWavBuffer,
  sanitizeSrtSpeechText,
  splitWavIntoCueClips,
} from './src/utils/audioMastering.ts';
import {
  mixVoiceWithAmbience,
  type AmbiencePreset,
} from './src/utils/ambientAudio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set(['Kore', 'Zephyr', 'Aoede']);
const ALLOWED_TTS_MODELS = new Set([
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
]);
const ALLOWED_AMBIENCE_PRESETS = new Set<AmbiencePreset>([
  'none',
  'tanpura',
  'twilight_pad',
]);

// Bounded in-memory cache so re-mixing music/chime/clarity or adjusting timestamps uses 0 extra API quota
const MAX_CUE_CACHE_SIZE = 240;
const rawCueCache = new Map<
  string,
  { wavBytes: Uint8Array; modelUsed: string }
>();

function getCachedCue(key: string) {
  return rawCueCache.get(key);
}

function setCachedCue(
  key: string,
  val: { wavBytes: Uint8Array; modelUsed: string }
) {
  if (rawCueCache.size >= MAX_CUE_CACHE_SIZE) {
    const oldestKey = rawCueCache.keys().next().value;
    if (oldestKey) rawCueCache.delete(oldestKey);
  }
  rawCueCache.set(key, val);
}

function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate narration.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  let msg = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      msg = parsed.error.message;
    }
  } catch {
    // Not JSON
  }

  if (/RESOURCE_EXHAUSTED|Quota exceeded|exceeded your current quota|limit:\s*\d+/i.test(msg)) {
    const retryMatch = msg.match(/Please retry in ([^\s.]+s)/i);
    const retryText = retryMatch ? ` Retry window: ${retryMatch[1]}.` : '';
    return `Gemini TTS free-tier daily quota reached for both voice models.${retryText} Use a billing-enabled API key in Settings > Secrets or retry after the quota resets.`;
  }

  return msg;
}

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const status = (err as { status?: number })?.status;
  return (
    status === 429 ||
    /429|RESOURCE_EXHAUSTED|Quota exceeded|exceeded your current quota|rate-limit/i.test(
      raw
    )
  );
}

async function generateWithRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  delayMs = 700
): Promise<T> {
  try {
    return await fn();
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    // Fail fast on deterministic argument, key, or daily quota exhaustion errors
    if (
      isQuotaError(err) ||
      /GEMINI_API_KEY|Unknown name|Cannot find field|INVALID_ARGUMENT/i.test(raw)
    ) {
      throw err;
    }
    if (retries > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
      return generateWithRetry(fn, retries - 1, Math.round(delayMs * 1.6));
    }
    throw err;
  }
}

async function generateTtsClip(params: {
  model: string;
  text: string;
  styleDirective: string;
  voiceName: string;
}): Promise<{
  base64Audio: string;
  wavBytes: Uint8Array;
  modelUsed: string;
  fallbackUsed: boolean;
}> {
  const cleanSpeechText = sanitizeSrtSpeechText(params.text) || params.text.trim();

  const executeModel = async (targetModel: string) => {
    const callApi = async (apiVersion: string, includeSpeechMetadata: boolean) => {
      const ai = getAiClient(apiVersion);
      return ai.models.generateContent({
        model: targetModel,
        contents: [
          {
            role: 'user',
            parts: [
              includeSpeechMetadata
                ? {
                    text: cleanSpeechText,
                    speechMetadata: {
                      style: params.styleDirective,
                    },
                  }
                : {
                    text: `Speak in this style: ${params.styleDirective}\n\n${cleanSpeechText}`,
                  },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: params.voiceName },
            },
          },
        },
      });
    };

    let response;
    try {
      response = await generateWithRetry(() => callApi('v1beta', true), 2);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err ?? '');
      if (/Unknown name|Cannot find field|INVALID_ARGUMENT/i.test(raw)) {
        try {
          response = await generateWithRetry(() => callApi('v1alpha', true), 1);
        } catch {
          response = await generateWithRetry(() => callApi('v1beta', false), 1);
        }
      } else {
        throw err;
      }
    }

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      throw new Error('No audio data returned from speech model.');
    }

    const wavBytes = new Uint8Array(Buffer.from(base64Audio, 'base64'));
    if (wavBytes.length <= 44) {
      throw new Error('Speech model returned an empty audio frame.');
    }

    return { base64Audio, wavBytes };
  };

  try {
    const res = await executeModel(params.model);
    return { ...res, modelUsed: params.model, fallbackUsed: false };
  } catch (primaryErr: unknown) {
    const raw =
      primaryErr instanceof Error ? primaryErr.message : String(primaryErr ?? '');
    if (/GEMINI_API_KEY/i.test(raw)) {
      throw primaryErr;
    }

    // Bidirectional fallback between the two Gemini TTS models on quota/transient errors
    const alternateModel =
      params.model === 'gemini-3.8-flash-tts'
        ? 'gemini-3.8-flash-lite-tts'
        : 'gemini-3.8-flash-tts';

    try {
      const fallbackRes = await executeModel(alternateModel);
      return {
        ...fallbackRes,
        modelUsed: alternateModel,
        fallbackUsed: true,
      };
    } catch (fallbackErr: unknown) {
      // Throw the most informative error (prefer primary quota details if both exhausted)
      throw isQuotaError(fallbackErr) ? fallbackErr : primaryErr;
    }
  }
}

interface SrtCueInput {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  toneHint?: ToneHint;
}

interface SrtPipelineBody {
  cues?: SrtCueInput[];
  voiceName?: string;
  model?: string;
  paceWpm?: number;
  enableVoiceClarity?: boolean;
  ambiencePreset?: AmbiencePreset;
  ambienceLevel?: number;
  includeSoftChime?: boolean;
}

function buildCueBatchSeparatorText(texts: string[]): string {
  return texts
    .map((raw) => {
      const t = raw.trim();
      if (!t) return '';
      if (t.endsWith('...') || t.endsWith('।') || t.endsWith('.') || t.endsWith('?')) {
        return t;
      }
      return `${t}...`;
    })
    .filter(Boolean)
    .join('\n\n');
}

async function runSrtNarrationPipeline(
  body: SrtPipelineBody,
  onProgress?: (event: {
    current: number;
    total: number;
    cueIndex: number;
  }) => void
) {
  const rawCues = Array.isArray(body?.cues) ? body.cues : [];
  if (rawCues.length === 0) {
    const err = new Error('At least one valid SRT cue is required.');
    (err as { status?: number }).status = 400;
    throw err;
  }
  if (rawCues.length > 60) {
    const err = new Error('Please limit SRT voiceover generation to 60 cues per batch.');
    (err as { status?: number }).status = 400;
    throw err;
  }

  const validCues = rawCues
    .map((cue, idx) => ({
      index: cue.index ?? idx + 1,
      startMs: Math.max(0, Number(cue.startMs) || 0),
      endMs: Math.max(
        Math.max(0, Number(cue.startMs) || 0) + 500,
        Number(cue.endMs) || (Number(cue.startMs) || 0) + 3000
      ),
      text: sanitizeSrtSpeechText(String(cue?.text ?? '')),
      toneHint: (cue.toneHint ?? 'middle') as ToneHint,
    }))
    .filter((c) => c.text.length > 0);

  if (validCues.length === 0) {
    const err = new Error('No non-empty SRT cues found to narrate.');
    (err as { status?: number }).status = 400;
    throw err;
  }

  const voiceName =
    body.voiceName && ALLOWED_VOICES.has(body.voiceName) ? body.voiceName : 'Kore';
  const model =
    body.model && ALLOWED_TTS_MODELS.has(body.model)
      ? body.model
      : 'gemini-3.8-flash-lite-tts';
  const paceWpm =
    typeof body.paceWpm === 'number'
      ? Math.min(125, Math.max(110, body.paceWpm))
      : 118;

  const enableVoiceClarity = body.enableVoiceClarity !== false;
  const ambiencePreset: AmbiencePreset =
    body.ambiencePreset && ALLOWED_AMBIENCE_PRESETS.has(body.ambiencePreset)
      ? body.ambiencePreset
      : 'none';
  const ambienceLevel =
    typeof body.ambienceLevel === 'number'
      ? Math.min(0.35, Math.max(0, body.ambienceLevel))
      : 0.14;
  const includeSoftChime = Boolean(body.includeSoftChime);

  const rawCueWavs = new Array<Uint8Array>(validCues.length);
  let anyFallbackUsed = false;
  let effectiveModelUsed = model;

  // Step 1: Collect uncached cues and group into quota-friendly batches (max 10 cues or ~1800 chars per API call)
  const uncachedIndices: number[] = [];
  for (let i = 0; i < validCues.length; i += 1) {
    const cacheKey = `${voiceName}::${paceWpm}::${validCues[i].text}`;
    const cached = getCachedCue(cacheKey);
    if (cached) {
      rawCueWavs[i] = cached.wavBytes;
      effectiveModelUsed = cached.modelUsed;
    } else {
      uncachedIndices.push(i);
    }
  }

  const MAX_CUES_PER_CALL = 10;
  const MAX_CHARS_PER_CALL = 1800;
  const batches: number[][] = [];
  let currentBatch: number[] = [];
  let currentChars = 0;

  for (const idx of uncachedIndices) {
    const cueLen = validCues[idx].text.length;
    if (
      currentBatch.length > 0 &&
      (currentBatch.length >= MAX_CUES_PER_CALL ||
        currentChars + cueLen > MAX_CHARS_PER_CALL)
    ) {
      batches.push(currentBatch);
      currentBatch = [];
      currentChars = 0;
    }
    currentBatch.push(idx);
    currentChars += cueLen;
  }
  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  // Step 2: Synthesize each batch in 1 API request and split at inter-cue silence valleys
  let completedCues = validCues.length - uncachedIndices.length;
  for (const batch of batches) {
    const firstCue = validCues[batch[0]];
    onProgress?.({
      current: Math.min(validCues.length, completedCues + 1),
      total: validCues.length,
      cueIndex: firstCue.index,
    });

    const batchTexts = batch.map((i) => validCues[i].text);
    const promptText =
      batch.length === 1 ? batchTexts[0] : buildCueBatchSeparatorText(batchTexts);
    const toneHint: ToneHint =
      batch.length === 1 ? firstCue.toneHint : 'middle';
    const styleDirective = buildTtsStyleDirective(toneHint, paceWpm);

    const { wavBytes: rawBatchWav, modelUsed, fallbackUsed } =
      await generateTtsClip({
        model: effectiveModelUsed,
        text: promptText,
        styleDirective,
        voiceName,
      });

    if (fallbackUsed || modelUsed !== model) {
      anyFallbackUsed = true;
      effectiveModelUsed = modelUsed;
    }

    const slicedWavs =
      batch.length === 1
        ? [rawBatchWav]
        : splitWavIntoCueClips(rawBatchWav, batchTexts);

    for (let j = 0; j < batch.length; j += 1) {
      const targetIdx = batch[j];
      const clip = slicedWavs[j] ?? rawBatchWav;
      rawCueWavs[targetIdx] = clip;
      const cacheKey = `${voiceName}::${paceWpm}::${validCues[targetIdx].text}`;
      setCachedCue(cacheKey, { wavBytes: clip, modelUsed: effectiveModelUsed });
    }

    completedCues += batch.length;
    onProgress?.({
      current: Math.min(validCues.length, completedCues),
      total: validCues.length,
      cueIndex: validCues[batch[batch.length - 1]].index,
    });
  }

  // Step 3: Apply clarity mastering to each cue and assemble timed WAV + optional ambience
  const cueResults: Array<{
    index: number;
    targetStartMs: number;
    targetEndMs: number;
    audioBase64: string;
  }> = [];
  const timedInputs: Array<{
    index: number;
    startMs: number;
    endMs: number;
    wavBytes: Uint8Array;
  }> = [];

  for (let i = 0; i < validCues.length; i += 1) {
    const cue = validCues[i];
    const rawWav = rawCueWavs[i];
    const masteredWav = enableVoiceClarity
      ? masterWavBuffer(rawWav, { enableMastering: true })
      : rawWav;
    const masteredBase64 = Buffer.from(masteredWav).toString('base64');

    cueResults.push({
      index: cue.index,
      targetStartMs: cue.startMs,
      targetEndMs: cue.endMs,
      audioBase64: masteredBase64,
    });

    timedInputs.push({
      index: cue.index,
      startMs: cue.startMs,
      endMs: cue.endMs,
      wavBytes: masteredWav,
    });
  }

  const assembled = assembleTimedWav(timedInputs);
  const finalWav = mixVoiceWithAmbience(assembled.wavBytes, {
    preset: ambiencePreset,
    ambienceLevel,
    includeSoftChime,
  });
  const timedAudioBase64 = Buffer.from(finalWav).toString('base64');

  const segments = cueResults.map((r) => {
    const placement = assembled.placements.find((p) => p.index === r.index);
    return {
      index: r.index,
      targetStartMs: r.targetStartMs,
      targetEndMs: r.targetEndMs,
      actualStartMs: placement?.actualStartMs ?? r.targetStartMs,
      actualEndMs: placement?.actualEndMs ?? r.targetEndMs,
      clipDurationMs: placement?.clipDurationMs ?? 0,
      audioBase64: r.audioBase64,
    };
  });

  return {
    segments,
    timedAudioBase64,
    totalDurationMs: assembled.totalDurationMs,
    voiceName,
    modelUsed: effectiveModelUsed,
    fallbackUsed: anyFallbackUsed,
    paceWpm,
    voiceClarityApplied: enableVoiceClarity,
    ambiencePreset,
    includeSoftChime,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // SRT-synchronized Voiceover Generation Endpoint (JSON)
  app.post('/api/narrate-srt', async (req, res) => {
    try {
      const result = await runSrtNarrationPipeline(req.body as SrtPipelineBody);
      res.json(result);
    } catch (err: unknown) {
      const message = formatGeminiError(err);
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  // Streaming NDJSON SRT-synchronized Voiceover Generation Endpoint with live cue progress
  app.post('/api/narrate-srt-stream', async (req, res) => {
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    try {
      const result = await runSrtNarrationPipeline(
        req.body as SrtPipelineBody,
        (progress) => {
          writeEvent({ type: 'progress', ...progress });
        }
      );
      writeEvent({ type: 'complete', data: result });
      res.end();
    } catch (err: unknown) {
      const message = formatGeminiError(err);
      writeEvent({ type: 'error', error: message });
      res.end();
    }
  });

  // Paragraph-based narration endpoint (preserved for direct reading mode)
  app.post('/api/narrate', async (req, res) => {
    try {
      const body = req.body as {
        paragraphs?: Array<{ id?: string; text: string; toneHint?: ToneHint }>;
        voiceName?: string;
        model?: string;
        paceWpm?: number;
      };

      const paragraphs = Array.isArray(body?.paragraphs) ? body.paragraphs : [];
      if (paragraphs.length === 0) {
        res.status(400).json({ error: 'At least one story paragraph is required.' });
        return;
      }
      if (paragraphs.length > 20) {
        res
          .status(400)
          .json({ error: 'Please limit narration requests to 20 paragraphs at a time.' });
        return;
      }

      const voiceName =
        body.voiceName && ALLOWED_VOICES.has(body.voiceName) ? body.voiceName : 'Kore';
      const model =
        body.model && ALLOWED_TTS_MODELS.has(body.model)
          ? body.model
          : 'gemini-3.8-flash-lite-tts';
      const paceWpm =
        typeof body.paceWpm === 'number'
          ? Math.min(125, Math.max(110, body.paceWpm))
          : 118;

      const generatedSegments: Array<{ id: string; audioBase64: string }> = [];
      const wavBuffers: Uint8Array[] = [];

      for (let i = 0; i < paragraphs.length; i += 1) {
        const item = paragraphs[i];
        const cleanText = sanitizeSrtSpeechText(String(item?.text ?? ''));
        if (!cleanText) continue;

        const toneHint: ToneHint = item.toneHint ?? 'middle';
        const styleDirective = buildTtsStyleDirective(toneHint, paceWpm);

        const { wavBytes: rawWav } = await generateTtsClip({
          model,
          text: cleanText,
          styleDirective,
          voiceName,
        });

        const masteredWav = masterWavBuffer(rawWav, { enableMastering: true });
        wavBuffers.push(masteredWav);
        generatedSegments.push({
          id: item.id || `seg-${i + 1}`,
          audioBase64: Buffer.from(masteredWav).toString('base64'),
        });
      }

      if (generatedSegments.length === 0) {
        res.status(400).json({ error: 'No non-empty text found to narrate.' });
        return;
      }

      const merged = concatWavBuffers(wavBuffers);
      const mergedAudioBase64 = Buffer.from(merged).toString('base64');

      res.json({
        segments: generatedSegments,
        mergedAudioBase64,
        voiceName,
        modelUsed: model,
        paceWpm,
      });
    } catch (err: unknown) {
      const message = formatGeminiError(err);
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  // Hindu Devotional Story & SRT Drafting Endpoint
  app.post('/api/stories/adapt', async (req, res) => {
    try {
      const body = req.body as {
        prompt?: string;
      };

      const userPrompt = String(body?.prompt ?? '').trim();
      if (!userPrompt || userPrompt.length < 4) {
        res
          .status(400)
          .json({ error: 'Please provide a devotional story topic or draft.' });
        return;
      }

      const ai = getAiClient();

      const systemInstruction = [
        'You are a reverent Bengali-Hindu devotional storyteller crafting voiceover scripts for a warm, soft female narrator (like a caring elder sister or grandmother telling a Puranic or devotional story at twilight).',
        'Strictly obey every rule:',
        '1. Write the narration in graceful, standard Bengali using respectful Bengali-Hindu pronunciation for Sanskrit shlokas, deity names, and Sanatan terms (e.g., ওঁ, শ্রীকৃষ্ণ, নারায়ণ, শ্রীরাম, মহাদেব, ভক্তি, ধর্ম, প্রণাম).',
        '2. Use "..." for reflective pauses after sacred names, mantras, and key moments, "," for short gentle breaths, and "।" or "." for complete thoughts.',
        '3. Narrator voice only: NEVER include speaker labels, NEVER voice Bhagavan or deities in dramatic character voices, and NEVER use exclamation marks, sound effect tags like [shankh] or (bell), shouting, or humor.',
        '4. Open softly with a welcoming devotional tone, slow down slightly at Gita/Puranic moral lessons, and close with a calm, peaceful pause ("...") without any promotional or sales call to action.',
        '5. Produce 4 to 5 concise paragraphs suitable for an unhurried 110-125 WPM voiceover.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a reverent Bengali Hindu devotional narration script based on this request:\n\n${userPrompt}`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titleBn: {
                type: Type.STRING,
                description: 'Gentle Bengali devotional story title.',
              },
              titleEn: {
                type: Type.STRING,
                description: 'Concise English title.',
              },
              subtitle: {
                type: Type.STRING,
                description: 'One-sentence English summary of the devotional reflection.',
              },
              theme: {
                type: Type.STRING,
                description: 'Two-word theme such as Bhakti & Humility.',
              },
              moralNoteEn: {
                type: Type.STRING,
                description: 'Brief English spiritual reflection.',
              },
              paragraphs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    textBn: {
                      type: Type.STRING,
                      description: 'Bengali narration paragraph with ... , and । cues.',
                    },
                    translationEn: {
                      type: Type.STRING,
                      description: 'Warm English translation of the paragraph.',
                    },
                    toneHint: {
                      type: Type.STRING,
                      description: 'One of: opening, middle, moral, closing',
                    },
                  },
                  required: ['textBn', 'translationEn', 'toneHint'],
                },
              },
            },
            required: [
              'titleBn',
              'titleEn',
              'subtitle',
              'theme',
              'moralNoteEn',
              'paragraphs',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        paragraphs?: Array<{ textBn: string }>;
        srtText?: string;
      };
      if (Array.isArray(parsed.paragraphs)) {
        parsed.srtText = paragraphsToSrt(parsed.paragraphs, 118);
      }
      res.json(parsed);
    } catch (err: unknown) {
      const message = formatGeminiError(err);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Noor Katha listening on http://localhost:${PORT}`);
  });
}

createServer();
