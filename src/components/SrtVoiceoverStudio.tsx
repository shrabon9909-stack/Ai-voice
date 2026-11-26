import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Upload,
  Volume2,
} from 'lucide-react';
import type { FaithStory } from '../data/stories';
import type { AmbiencePreset } from '../utils/ambientAudio';
import { formatClockMs, parseSrt } from '../utils/srtParser';
import { analyzeNarrationScript } from '../utils/voiceDirection';

interface SrtSegmentResponse {
  index: number;
  targetStartMs: number;
  targetEndMs: number;
  actualStartMs: number;
  actualEndMs: number;
  clipDurationMs: number;
  audioBase64: string;
}

interface SrtVoiceoverState {
  segments: SrtSegmentResponse[];
  timedAudioBase64: string;
  totalDurationMs: number;
  voiceName: string;
  modelUsed: string;
  fallbackUsed?: boolean;
  paceWpm: number;
  voiceClarityApplied?: boolean;
  ambiencePreset?: AmbiencePreset;
  includeSoftChime?: boolean;
}

interface SrtVoiceoverStudioProps {
  srtText: string;
  activeTitle: string;
  sampleStories: FaithStory[];
  selectedStoryId: string;
  onChangeSrtText: (nextSrt: string) => void;
  onSelectSampleStory: (story: FaithStory) => void;
}

function base64ToBlobUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export const SrtVoiceoverStudio: React.FC<SrtVoiceoverStudioProps> = ({
  srtText,
  activeTitle,
  sampleStories,
  selectedStoryId,
  onChangeSrtText,
  onSelectSampleStory,
}) => {
  const [viewMode, setViewMode] = useState<'both' | 'editor' | 'timeline'>('both');
  const [voiceName, setVoiceName] = useState<'Kore' | 'Zephyr' | 'Aoede'>('Kore');
  const [ttsModel, setTtsModel] = useState<
    'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'
  >('gemini-3.8-flash-lite-tts');
  const [targetWpm, setTargetWpm] = useState<number>(118);
  const [enableVoiceClarity, setEnableVoiceClarity] = useState<boolean>(true);
  const [ambiencePreset, setAmbiencePreset] = useState<AmbiencePreset>('none');
  const [ambienceLevel, setAmbienceLevel] = useState<number>(0.14);
  const [includeSoftChime, setIncludeSoftChime] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);

  const [isGenerating, setIsGenerating] = useState(false);
  const [synthesisProgress, setSynthesisProgress] = useState<{
    current: number;
    total: number;
    cueIndex: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [voiceover, setVoiceover] = useState<SrtVoiceoverState | null>(null);

  const [isPlayingMaster, setIsPlayingMaster] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [masterDurationMs, setMasterDurationMs] = useState(0);
  const [previewCueIndex, setPreviewCueIndex] = useState<number | null>(null);

  const masterAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const blobUrlsRef = useRef<string[]>([]);

  const parsed = useMemo(() => parseSrt(srtText), [srtText]);

  const combinedText = useMemo(
    () => parsed.cues.map((c) => c.text).join('\n\n'),
    [parsed.cues]
  );

  const analysis = useMemo(
    () => analyzeNarrationScript(combinedText, targetWpm),
    [combinedText, targetWpm]
  );

  // Create Blob URLs for master timed WAV & per-cue previews
  const { masterBlobUrl, cuePreviewUrls } = useMemo(() => {
    blobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    blobUrlsRef.current = [];
    if (!voiceover) {
      return { masterBlobUrl: null, cuePreviewUrls: new Map<number, string>() };
    }
    const masterUrl = base64ToBlobUrl(voiceover.timedAudioBase64);
    const urls = new Map<number, string>();
    blobUrlsRef.current.push(masterUrl);
    for (const seg of voiceover.segments) {
      const segUrl = base64ToBlobUrl(seg.audioBase64);
      blobUrlsRef.current.push(segUrl);
      urls.set(seg.index, segUrl);
    }
    return { masterBlobUrl: masterUrl, cuePreviewUrls: urls };
  }, [voiceover]);

  useEffect(() => {
    return () => {
      blobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Reset generated playback state if SRT text is edited
  useEffect(() => {
    if (masterAudioRef.current) {
      masterAudioRef.current.pause();
      masterAudioRef.current.currentTime = 0;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setIsPlayingMaster(false);
    setPreviewCueIndex(null);
    setCurrentTimeMs(0);
  }, [srtText]);

  useEffect(() => {
    if (masterAudioRef.current) {
      masterAudioRef.current.playbackRate = playbackSpeed;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const activeCueIndexDuringPlay = useMemo(() => {
    if (!voiceover || (!isPlayingMaster && currentTimeMs === 0)) return null;
    const match = voiceover.segments.find(
      (seg) =>
        currentTimeMs >= seg.actualStartMs && currentTimeMs <= seg.actualEndMs
    );
    return match ? match.index : null;
  }, [voiceover, isPlayingMaster, currentTimeMs]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      onChangeSrtText(content);
      setVoiceover(null);
      setErrorMsg(null);
      setUploadNotice(`Loaded "${file.name}"`);
    } catch {
      setErrorMsg('Unable to read the selected SRT file.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handlePasteFromClipboard = async () => {
    setErrorMsg(null);
    try {
      if (navigator.clipboard?.readText) {
        const clip = await navigator.clipboard.readText();
        if (clip.trim()) {
          onChangeSrtText(clip);
          setVoiceover(null);
          setUploadNotice('Pasted SRT from clipboard');
          return;
        }
      }
      textareaRef.current?.focus();
      setUploadNotice('Paste directly inside the SRT editor box (Ctrl+V / Cmd+V)');
    } catch {
      textareaRef.current?.focus();
      setUploadNotice('Press Ctrl+V / Cmd+V inside the SRT editor box to paste');
    }
  };

  const handleClearSrt = () => {
    onChangeSrtText('');
    setVoiceover(null);
    setErrorMsg(null);
    setUploadNotice('Editor cleared — paste your SRT script');
    textareaRef.current?.focus();
  };

  const handleGenerateVoiceover = async () => {
    if (isGenerating) return;
    if (parsed.cues.length === 0) {
      setErrorMsg('Please provide valid SRT cues with timestamps before generating.');
      return;
    }

    setIsGenerating(true);
    setSynthesisProgress({
      current: 1,
      total: parsed.cues.length,
      cueIndex: parsed.cues[0]?.index ?? 1,
    });
    setErrorMsg(null);
    setIsPlayingMaster(false);
    setPreviewCueIndex(null);

    if (masterAudioRef.current) masterAudioRef.current.pause();
    if (previewAudioRef.current) previewAudioRef.current.pause();

    try {
      const response = await fetch('/api/narrate-srt-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cues: parsed.cues.map((c) => ({
            index: c.index,
            startMs: c.startMs,
            endMs: c.endMs,
            text: c.text,
            toneHint: c.toneHint,
          })),
          voiceName,
          model: ttsModel,
          paceWpm: targetWpm,
          enableVoiceClarity,
          ambiencePreset,
          ambienceLevel,
          includeSoftChime,
        }),
      });

      if (!response.ok) {
        let message = 'Unable to generate SRT voiceover. Please try again.';
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson?.error) message = errJson.error;
        } catch {
          // Ignore JSON parse fallback
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error('Streaming response unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalPayload: SrtVoiceoverState | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          const evt = JSON.parse(line) as
            | { type: 'progress'; current: number; total: number; cueIndex: number }
            | { type: 'complete'; data: SrtVoiceoverState }
            | { type: 'error'; error: string };

          if (evt.type === 'progress') {
            setSynthesisProgress({
              current: evt.current,
              total: evt.total,
              cueIndex: evt.cueIndex,
            });
          } else if (evt.type === 'complete') {
            finalPayload = evt.data;
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Voiceover synthesis failed.');
          }
        }
      }

      if (buffer.trim()) {
        const evt = JSON.parse(buffer.trim()) as
          | { type: 'complete'; data: SrtVoiceoverState }
          | { type: 'error'; error: string };
        if (evt.type === 'complete') {
          finalPayload = evt.data;
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'Voiceover synthesis failed.');
        }
      }

      if (!finalPayload) {
        throw new Error('Voiceover stream ended before completing.');
      }

      setVoiceover(finalPayload);
      setCurrentTimeMs(0);
      setMasterDurationMs(finalPayload.totalDurationMs);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to reach TTS voiceover service.'
      );
    } finally {
      setIsGenerating(false);
      setSynthesisProgress(null);
    }
  };

  const toggleMasterPlay = () => {
    if (!masterBlobUrl || !masterAudioRef.current) return;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewCueIndex(null);
    }
    const el = masterAudioRef.current;
    if (isPlayingMaster) {
      el.pause();
      setIsPlayingMaster(false);
      return;
    }
    if (el.src !== masterBlobUrl) {
      el.src = masterBlobUrl;
    }
    el.playbackRate = playbackSpeed;
    el.play()
      .then(() => setIsPlayingMaster(true))
      .catch(() => setIsPlayingMaster(false));
  };

  const playCuePreview = (cueIndex: number) => {
    const url = cuePreviewUrls.get(cueIndex);
    if (!url || !previewAudioRef.current) return;
    if (masterAudioRef.current) {
      masterAudioRef.current.pause();
      setIsPlayingMaster(false);
    }
    const el = previewAudioRef.current;
    if (previewCueIndex === cueIndex && !el.paused) {
      el.pause();
      setPreviewCueIndex(null);
      return;
    }
    el.src = url;
    el.playbackRate = playbackSpeed;
    setPreviewCueIndex(cueIndex);
    el.play().catch(() => setPreviewCueIndex(null));
  };

  const srtDownloadUrl = useMemo(() => {
    const blob = new Blob([srtText], { type: 'text/plain;charset=utf-8' });
    return URL.createObjectURL(blob);
  }, [srtText]);

  useEffect(() => {
    return () => URL.revokeObjectURL(srtDownloadUrl);
  }, [srtDownloadUrl]);

  return (
    <section
      id="srt-studio"
      className="scroll-mt-24 border-b border-stone-200 bg-[#FBF9F5]"
    >
      <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
        <audio
          ref={masterAudioRef}
          onTimeUpdate={() => {
            if (masterAudioRef.current) {
              setCurrentTimeMs(Math.round(masterAudioRef.current.currentTime * 1000));
              if (masterAudioRef.current.duration) {
                setMasterDurationMs(
                  Math.round(masterAudioRef.current.duration * 1000)
                );
              }
            }
          }}
          onEnded={() => {
            setIsPlayingMaster(false);
            setCurrentTimeMs(0);
          }}
          onPause={() => setIsPlayingMaster(false)}
          className="hidden"
        />
        <audio
          ref={previewAudioRef}
          onEnded={() => setPreviewCueIndex(null)}
          onPause={() => setPreviewCueIndex(null)}
          className="hidden"
        />

        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-stone-200 mb-8">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-stone-500 mb-2">
              SRT-Aligned Text-to-Speech Workspace
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900 mb-1">
              SRT Voiceover Studio
            </h2>
            <p className="text-sm text-stone-600">
              Active Script: <span className="font-medium text-stone-900">{activeTitle}</span>
              {uploadNotice ? ` · ${uploadNotice}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              id="srt-file-upload"
              type="file"
              accept=".srt,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] border border-stone-300 bg-[#F3EDE2] hover:bg-[#E7DFD1] text-stone-900 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#78350F]" aria-hidden="true" />
              <span>Upload .SRT File</span>
            </button>

            <a
              href={srtDownloadUrl}
              download="devotional-voiceover.srt"
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] border border-stone-300 bg-[#FBF9F5] hover:bg-[#F3EDE2] text-stone-800 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export .SRT</span>
            </a>

            <div
              role="tablist"
              aria-label="SRT workspace view"
              className="flex items-center gap-1 p-1 bg-[#F3EDE2] rounded-md border border-stone-200"
            >
              {(
                [
                  { id: 'both', label: 'Split View' },
                  { id: 'editor', label: 'SRT Editor' },
                  { id: 'timeline', label: 'Cue Sheet' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === tab.id}
                  onClick={() => setViewMode(tab.id)}
                  className={`px-3 py-1.5 min-h-[32px] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === tab.id
                      ? 'bg-[#FBF9F5] text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sample SRT Preset Switcher */}
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-stone-600">
          <span className="uppercase tracking-[0.12em] text-stone-500 mr-2">
            Sample Devotional SRTs:
          </span>
          {sampleStories.map((story) => {
            const active = story.id === selectedStoryId;
            return (
              <button
                key={story.id}
                type="button"
                onClick={() => {
                  onSelectSampleStory(story);
                  setUploadNotice(null);
                }}
                className={`px-3 py-1.5 min-h-[34px] rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#78350F] bg-[#F3EDE2] text-stone-900 font-medium'
                    : 'border-stone-200 bg-[#FBF9F5] hover:bg-[#F3EDE2]/60 text-stone-700'
                }`}
              >
                {story.number}. {story.titleEn}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 8 Columns: SRT Editor + Parsed Cue Timeline */}
          <div className="lg:col-span-8 space-y-6">
            {viewMode !== 'timeline' && (
              <div className="bg-[#F3EDE2]/55 border border-stone-200 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
                  <label
                    htmlFor="srt-raw-editor"
                    className="text-xs font-medium text-stone-700"
                  >
                    Copy-Paste or Edit SubRip (.srt) Script
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono tabular-nums text-stone-500 mr-1">
                      {parsed.cues.length} cues · {formatClockMs(parsed.totalTimelineMs)} timeline
                    </span>
                    <button
                      type="button"
                      onClick={handlePasteFromClipboard}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[30px] border border-stone-300 bg-[#FBF9F5] hover:bg-[#E7DFD1] text-stone-800 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 text-[#78350F]" aria-hidden="true" />
                      <span>Paste SRT</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSrt}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[30px] border border-stone-300 bg-[#FBF9F5] hover:bg-stone-100 text-stone-700 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>
                <textarea
                  ref={textareaRef}
                  id="srt-raw-editor"
                  rows={10}
                  value={srtText}
                  onChange={(e) => {
                    onChangeSrtText(e.target.value);
                    setUploadNotice(null);
                  }}
                  placeholder={`Paste your .srt script here, e.g.:\n\n1\n00:00:00,500 --> 00:00:06,500\nওঁ নমো ভগবতে বাসুদেবায়... সন্ধ্যা নামলে প্রদীপের আলোয় শুরু হয় ভক্তির গল্প।`}
                  className="w-full p-4 bg-[#FBF9F5] border border-stone-300 rounded-md font-mono text-sm leading-relaxed text-stone-900 focus-visible:outline-2 focus-visible:outline-[#78350F]"
                />

                {parsed.errors.length > 0 && (
                  <div
                    role="alert"
                    className="mt-3 p-3 bg-[#FDF6F0] border border-[#9A3412]/35 rounded text-xs text-[#9A3412] space-y-1"
                  >
                    {parsed.errors.map((err) => (
                      <p key={err}>{err}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {viewMode !== 'editor' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-semibold text-stone-900">
                    Timed SRT Cue Sheet
                  </h3>
                  <span className="text-xs text-stone-500 font-mono tabular-nums">
                    {parsed.cues.length} cues parsed
                  </span>
                </div>

                {parsed.cues.length === 0 ? (
                  <div className="p-8 border border-stone-200 rounded-lg bg-[#FBF9F5] text-center text-sm text-stone-600">
                    Paste or upload a valid `.srt` file above to inspect timed voiceover cues.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {parsed.cues.map((cue) => {
                      const generatedSeg = voiceover?.segments.find(
                        (s) => s.index === cue.index
                      );
                      const isActiveCue =
                        activeCueIndexDuringPlay === cue.index ||
                        previewCueIndex === cue.index;

                      const toneLabel =
                        cue.toneHint === 'opening'
                          ? 'Soft Opening'
                          : cue.toneHint === 'moral'
                          ? 'Spiritual Reflection'
                          : cue.toneHint === 'closing'
                          ? 'Peaceful Close'
                          : 'Steady Narration';

                      return (
                        <div
                          key={`${cue.index}-${cue.startMs}`}
                          className={`p-4 rounded-lg border transition-colors ${
                            isActiveCue
                              ? 'bg-[#F3EDE2] border-[#78350F]'
                              : 'bg-[#FBF9F5] border-stone-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 mb-2 text-xs text-stone-500">
                            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                              <span className="font-semibold text-stone-900">
                                #{String(cue.index).padStart(2, '0')}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {cue.startTimeStr} → {cue.endTimeStr}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{(cue.durationMs / 1000).toFixed(1)}s window</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">{toneLabel}</span>
                            </div>

                            {generatedSeg && (
                              <div className="flex items-center gap-3">
                                <span className="font-mono tabular-nums text-[11px] text-[#14532D]">
                                  Clip {(generatedSeg.clipDurationMs / 1000).toFixed(1)}s @{' '}
                                  {(generatedSeg.actualStartMs / 1000).toFixed(1)}s
                                </span>
                                <button
                                  type="button"
                                  onClick={() => playCuePreview(cue.index)}
                                  className="text-xs font-medium text-[#78350F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {previewCueIndex === cue.index
                                    ? 'Stop Cue'
                                    : 'Preview Cue'}
                                </button>
                              </div>
                            )}
                          </div>

                          <p className="font-bengali text-base sm:text-[1.08rem] leading-[1.85] text-stone-900">
                            {cue.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right 4 Columns: Synthesis Studio, Master Player & Guardrails */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
            <div className="bg-[#F3EDE2] border border-stone-200 rounded-lg p-6 space-y-4">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-stone-500 mb-1">
                  Voiceover Synthesis
                </p>
                <h3 className="font-display text-2xl font-semibold text-stone-900">
                  Generate SRT Audio
                </h3>
              </div>

              <div>
                <label
                  htmlFor="srt-voice-select"
                  className="block text-xs font-medium text-stone-700 mb-1.5"
                >
                  Narrator Voice
                </label>
                <select
                  id="srt-voice-select"
                  value={voiceName}
                  onChange={(e) =>
                    setVoiceName(e.target.value as 'Kore' | 'Zephyr' | 'Aoede')
                  }
                  className="w-full px-3 py-2.5 min-h-[40px] bg-[#FBF9F5] border border-stone-300 rounded-md text-stone-900 text-sm focus-visible:outline-2 focus-visible:outline-[#78350F]"
                >
                  <option value="Kore">Kore — Elder Sister</option>
                  <option value="Zephyr">Zephyr — Grandmother</option>
                  <option value="Aoede">Aoede — Storyteller</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="srt-model-select"
                  className="block text-xs font-medium text-stone-700 mb-1.5"
                >
                  Speech Model
                </label>
                <select
                  id="srt-model-select"
                  value={ttsModel}
                  onChange={(e) =>
                    setTtsModel(
                      e.target.value as
                        | 'gemini-3.8-flash-lite-tts'
                        | 'gemini-3.8-flash-tts'
                    )
                  }
                  className="w-full px-3 py-2.5 min-h-[40px] bg-[#FBF9F5] border border-stone-300 rounded-md text-stone-900 text-sm focus-visible:outline-2 focus-visible:outline-[#78350F]"
                >
                  <option value="gemini-3.8-flash-lite-tts">
                    Flash Lite TTS (Standard)
                  </option>
                  <option value="gemini-3.8-flash-tts">
                    Flash TTS (Voice Design)
                  </option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="srt-wpm-range"
                    className="text-xs font-medium text-stone-700"
                  >
                    Target Pace
                  </label>
                  <span className="text-xs font-mono tabular-nums text-stone-800">
                    {targetWpm} WPM
                  </span>
                </div>
                <input
                  id="srt-wpm-range"
                  type="range"
                  min={110}
                  max={125}
                  step={1}
                  value={targetWpm}
                  onChange={(e) => setTargetWpm(Number(e.target.value))}
                  className="w-full accent-[#78350F] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-stone-500 font-mono tabular-nums mt-0.5">
                  <span>110 WPM</span>
                  <span>125 WPM</span>
                </div>
              </div>

              {/* Clarity & Subtle Ambience Mixing */}
              <div className="pt-3.5 border-t border-stone-200 space-y-3">
                <label
                  htmlFor="srt-clarity-toggle"
                  className="flex items-start gap-2.5 cursor-pointer"
                >
                  <input
                    id="srt-clarity-toggle"
                    type="checkbox"
                    checked={enableVoiceClarity}
                    onChange={(e) => setEnableVoiceClarity(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#78350F] rounded cursor-pointer"
                  />
                  <span className="text-xs leading-snug text-stone-800">
                    <span className="font-medium block">Voice Clarity Mastering</span>
                    <span className="text-stone-600">
                      Cleans low rumble, lifts Bengali diction, and levels cue volume.
                    </span>
                  </span>
                </label>

                <div>
                  <label
                    htmlFor="srt-ambience-select"
                    className="block text-xs font-medium text-stone-700 mb-1.5"
                  >
                    Background Music (Auto-Ducked)
                  </label>
                  <select
                    id="srt-ambience-select"
                    value={ambiencePreset}
                    onChange={(e) =>
                      setAmbiencePreset(e.target.value as AmbiencePreset)
                    }
                    className="w-full px-3 py-2 min-h-[38px] bg-[#FBF9F5] border border-stone-300 rounded-md text-stone-900 text-xs focus-visible:outline-2 focus-visible:outline-[#78350F]"
                  >
                    <option value="none">None — Pure Narrator Voice</option>
                    <option value="tanpura">Soft Tanpura Drone</option>
                    <option value="twilight_pad">Twilight Meditative Pad</option>
                  </select>
                </div>

                {ambiencePreset !== 'none' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="srt-ambience-level"
                        className="text-xs font-medium text-stone-700"
                      >
                        Music Level
                      </label>
                      <span className="text-xs font-mono tabular-nums text-stone-800">
                        {Math.round(ambienceLevel * 100)}%
                      </span>
                    </div>
                    <input
                      id="srt-ambience-level"
                      type="range"
                      min={0.05}
                      max={0.3}
                      step={0.01}
                      value={ambienceLevel}
                      onChange={(e) => setAmbienceLevel(Number(e.target.value))}
                      className="w-full accent-[#78350F] cursor-pointer"
                    />
                  </div>
                )}

                <label
                  htmlFor="srt-chime-toggle"
                  className="flex items-start gap-2.5 cursor-pointer"
                >
                  <input
                    id="srt-chime-toggle"
                    type="checkbox"
                    checked={includeSoftChime}
                    onChange={(e) => setIncludeSoftChime(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#78350F] rounded cursor-pointer"
                  />
                  <span className="text-xs leading-snug text-stone-800">
                    <span className="font-medium block">Soft Opening &amp; Closing Chime</span>
                    <span className="text-stone-600">
                      Adds a gentle temple bell chime at story start and close.
                    </span>
                  </span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleGenerateVoiceover}
                disabled={isGenerating || parsed.cues.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] bg-[#78350F] hover:bg-[#5F290B] disabled:opacity-60 text-[#FBF9F5] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>
                      {synthesisProgress
                        ? `Synthesizing Cue ${synthesisProgress.current} of ${synthesisProgress.total}...`
                        : `Synthesizing ${parsed.cues.length} Cues...`}
                    </span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {voiceover ? 'Regenerate SRT Voiceover' : 'Generate SRT Voiceover'}
                    </span>
                  </>
                )}
              </button>

              {isGenerating && synthesisProgress && (
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#78350F] transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (synthesisProgress.current /
                            Math.max(1, synthesisProgress.total)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-stone-600 text-right">
                    Cue #{synthesisProgress.cueIndex} ({synthesisProgress.current}/
                    {synthesisProgress.total})
                  </p>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 bg-[#FBF9F5] border border-[#9A3412]/40 rounded-md text-xs text-[#9A3412] leading-relaxed overflow-hidden break-words"
                >
                  <p className="font-semibold mb-1">Voiceover unavailable</p>
                  <p className="break-words">{errorMsg}</p>
                </div>
              )}

              {voiceover && masterBlobUrl ? (
                <div className="pt-4 border-t border-stone-200 space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <span>Timed Master Track</span>
                    <span className="font-mono tabular-nums">
                      {formatClockMs(currentTimeMs)} / {formatClockMs(masterDurationMs)}
                    </span>
                  </div>

                  {voiceover.fallbackUsed && (
                    <p className="text-[11px] text-stone-600">
                      Automatically switched to an alternate TTS model to complete your voiceover.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={toggleMasterPlay}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-[#14532D] hover:bg-[#0F3F22] text-[#FBF9F5] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isPlayingMaster ? (
                      <>
                        <Pause className="w-4 h-4" aria-hidden="true" />
                        <span>Pause Timed Voiceover</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" aria-hidden="true" />
                        <span>Play Timed Voiceover</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="srt-playback-speed"
                      className="text-xs text-stone-600"
                    >
                      Playback Speed
                    </label>
                    <select
                      id="srt-playback-speed"
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                      className="px-2.5 py-1.5 bg-[#FBF9F5] border border-stone-300 rounded text-xs font-mono tabular-nums text-stone-900"
                    >
                      <option value={0.9}>0.90x</option>
                      <option value={0.95}>0.95x</option>
                      <option value={1.0}>1.00x</option>
                      <option value={1.05}>1.05x</option>
                    </select>
                  </div>

                  <a
                    href={masterBlobUrl}
                    download="katha-vani-srt-voiceover.wav"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] border border-stone-300 bg-[#FBF9F5] hover:bg-stone-100 text-stone-800 text-xs font-medium rounded-md transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download Timed Voiceover (.wav)</span>
                  </a>
                </div>
              ) : (
                <p className="text-xs text-stone-600 pt-3 border-t border-stone-200 leading-relaxed">
                  Paste your SRT above, choose one of the three narrator voices with optional light tanpura or twilight music, and download your ready-to-use WAV track.
                </p>
              )}
            </div>

            {/* Guardrails & Cadence Breakdown */}
            <div className="bg-[#FBF9F5] border border-stone-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-stone-200">
                {analysis.isCompliant ? (
                  <>
                    <CheckCircle2
                      className="w-4 h-4 text-[#14532D] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-[#14532D]">
                      Voice Direction Guardrails Passed
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle
                      className="w-4 h-4 text-[#9A3412] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-[#9A3412]">
                      {analysis.wordCount === 0
                        ? 'Add SRT text to validate'
                        : 'Delivery adjustments suggested'}
                    </span>
                  </>
                )}
              </div>

              {analysis.findings.length > 0 && (
                <div className="space-y-2">
                  {analysis.findings.map((f) => (
                    <div
                      key={f.id}
                      className="p-2.5 rounded border border-[#9A3412]/30 bg-[#FDF6F0] text-xs text-[#9A3412]"
                    >
                      <p className="font-semibold">{f.rule}</p>
                      <p className="mt-0.5">{f.message}</p>
                    </div>
                  ))}
                </div>
              )}

              <dl className="divide-y divide-stone-200 text-xs">
                <div className="py-2 flex justify-between">
                  <dt className="text-stone-500">SRT Cues</dt>
                  <dd className="font-mono tabular-nums text-stone-900">
                    {parsed.cues.length}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-stone-500">SRT Timeline End</dt>
                  <dd className="font-mono tabular-nums text-stone-900">
                    {formatClockMs(parsed.totalTimelineMs)}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-stone-500">Word Count</dt>
                  <dd className="font-mono tabular-nums text-stone-900">
                    {analysis.wordCount}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-stone-500">Reflective Pauses (...)</dt>
                  <dd className="font-mono tabular-nums text-stone-900">
                    {analysis.reflectivePauses}
                  </dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-stone-500">Short Breaths (,)</dt>
                  <dd className="font-mono tabular-nums text-stone-900">
                    {analysis.shortBreaths}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
};
