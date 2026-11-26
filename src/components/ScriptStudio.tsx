import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import type { FaithStory } from '../data/stories';
import { paragraphsToSrt } from '../utils/srtParser';
import { analyzeNarrationScript, type ToneHint } from '../utils/voiceDirection';

interface ScriptStudioProps {
  onLoadCustomSrt: (titleEn: string, srtText: string, story: FaithStory) => void;
}

const DEFAULT_CUSTOM_SCRIPT = [
  'ওঁ নমো ভগবতে বাসুদেবায়... সন্ধ্যার নীরবতায় যখন প্রদীপের মৃদু আলো ছড়িয়ে পড়ে, তখন এসো আমরা কৃতজ্ঞতার একটি শান্ত গল্প শুনি।',
  'একজন সরল ভক্ত প্রতিদিন ভোরের আলো ফোটার আগেই ভগবান শ্রীকৃষ্ণের নাম স্মরণ করতেন... অল্পতেই তিনি পরম শান্তিতে থাকতেন।',
  'মনে রেখো, যে হৃদয়ে ভক্তি আর নম্রতা থাকে... সেখানে কখনো অশান্তি বাসা বাঁধতে পারে না। ওঁ শান্তি... এই প্রশান্তি নিয়েই বিশ্রাম নাও...',
].join('\n\n');

export const ScriptStudio: React.FC<ScriptStudioProps> = ({
  onLoadCustomSrt,
}) => {
  const [titleBn, setTitleBn] = useState('ভক্তি ও নম্র হৃদয়ের শান্তি');
  const [titleEn, setTitleEn] = useState('The Peace of a Devoted Heart');
  const [draftIdea, setDraftIdea] = useState('');
  const [scriptText, setScriptText] = useState(DEFAULT_CUSTOM_SCRIPT);
  const [isAdapting, setIsAdapting] = useState(false);
  const [adaptError, setAdaptError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const analysis = useMemo(
    () => analyzeNarrationScript(scriptText, 118),
    [scriptText]
  );

  const handleDraftWithGemini = async () => {
    const trimmed = draftIdea.trim();
    if (!trimmed) {
      setAdaptError('Please enter a short devotional topic or moral idea first.');
      return;
    }

    setIsAdapting(true);
    setAdaptError(null);

    try {
      const response = await fetch('/api/stories/adapt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
      });

      const data = (await response.json()) as {
        error?: string;
        titleBn?: string;
        titleEn?: string;
        paragraphs?: Array<{
          textBn: string;
          translationEn: string;
          toneHint: ToneHint;
        }>;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Could not draft the devotional script.');
      }

      if (data.titleBn) setTitleBn(data.titleBn);
      if (data.titleEn) setTitleEn(data.titleEn);
      if (Array.isArray(data.paragraphs) && data.paragraphs.length > 0) {
        setScriptText(data.paragraphs.map((p) => p.textBn.trim()).join('\n\n'));
      }
      setValidationError(null);
    } catch (err: unknown) {
      setAdaptError(
        err instanceof Error ? err.message : 'Unable to reach script drafter.'
      );
    } finally {
      setIsAdapting(false);
    }
  };

  const handleConvertToSrt = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitleEn = titleEn.trim();
    const cleanedScript = scriptText.trim();

    if (!cleanedTitleEn || !cleanedScript || analysis.segments.length === 0) {
      setValidationError(
        'Please provide both an English title and at least one narration paragraph.'
      );
      return;
    }

    setValidationError(null);
    const paragraphs = analysis.segments.map((seg, idx) => ({
      id: `custom-p-${idx + 1}`,
      textBn: seg.text,
      translationEn: '',
      toneHint: seg.toneHint,
    }));
    const generatedSrt = paragraphsToSrt(paragraphs, 118);

    const customStory: FaithStory = {
      id: `custom-${Date.now()}`,
      number: 'Custom',
      titleBn: titleBn.trim() || cleanedTitleEn,
      titleEn: cleanedTitleEn,
      subtitle: 'Custom devotional narration converted into timed SRT cues.',
      theme: 'Custom Script',
      era: 'Personal Narration',
      imageUrl: '/src/assets/images/hero_lantern_manuscript_1795681513605.jpg',
      imageCaption: 'Custom Devotional Manuscript — Timed for voiceover synthesis.',
      moralNoteEn: 'Told gently with reflective pauses and serene closing stillness.',
      paragraphs,
      srtText: generatedSrt,
    };

    onLoadCustomSrt(cleanedTitleEn, generatedSrt, customStory);
  };

  return (
    <section id="studio" className="scroll-mt-24 bg-[#FBF9F5]">
      <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
        <div className="max-w-2xl mb-8">
          <p className="text-xs uppercase tracking-[0.18em] text-stone-500 mb-2">
            Script-to-SRT Drafter & Linter
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900 mb-3">
            Devotional Script Studio
          </h2>
          <p className="text-base text-stone-700 leading-relaxed">
            Write or draft a Bengali Hindu devotional story without timestamps, check every Voice Direction rule, and convert it automatically into timed SRT cues for voiceover generation.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleConvertToSrt}
            className="lg:col-span-8 bg-[#F3EDE2]/65 border border-stone-200 rounded-lg p-6 space-y-5"
          >
            <div className="p-4 bg-[#FBF9F5] border border-stone-200 rounded-md space-y-3">
              <label
                htmlFor="story-idea-input"
                className="block text-xs uppercase tracking-[0.14em] text-stone-600 font-medium"
              >
                Optional: Draft a Bengali Devotional Script from a Topic
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="story-idea-input"
                  type="text"
                  value={draftIdea}
                  onChange={(e) => setDraftIdea(e.target.value)}
                  placeholder="e.g., A serene story of Meera Bai’s devotion to Sri Krishna at twilight"
                  className="flex-1 px-3.5 py-2.5 min-h-[40px] bg-[#FBF9F5] border border-stone-300 rounded-md text-sm text-stone-900 placeholder:text-stone-400 focus-visible:outline-2 focus-visible:outline-[#78350F]"
                />
                <button
                  type="button"
                  onClick={handleDraftWithGemini}
                  disabled={isAdapting}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] border border-stone-300 bg-[#F3EDE2] hover:bg-[#E7DFD1] disabled:opacity-60 text-stone-900 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isAdapting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Drafting...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-[#78350F]" aria-hidden="true" />
                      <span>Draft Devotional Script</span>
                    </>
                  )}
                </button>
              </div>
              {adaptError && (
                <p role="alert" className="text-xs text-[#9A3412]">
                  {adaptError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="custom-title-bn"
                  className="block text-xs font-medium text-stone-700 mb-1.5"
                >
                  Story Title (Bengali)
                </label>
                <input
                  id="custom-title-bn"
                  type="text"
                  value={titleBn}
                  onChange={(e) => setTitleBn(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[40px] bg-[#FBF9F5] border border-stone-300 rounded-md font-bengali text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-[#78350F]"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-title-en"
                  className="block text-xs font-medium text-stone-700 mb-1.5"
                >
                  Story Title (English)
                </label>
                <input
                  id="custom-title-en"
                  type="text"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[40px] bg-[#FBF9F5] border border-stone-300 rounded-md text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-[#78350F]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="custom-script-textarea"
                className="block text-xs font-medium text-stone-700 mb-1.5"
              >
                Narration Script (separate paragraphs with a blank line; use ... for reflective pauses)
              </label>
              <textarea
                id="custom-script-textarea"
                rows={8}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                className="w-full p-4 bg-[#FBF9F5] border border-stone-300 rounded-md font-bengali text-base leading-[1.85] text-stone-900 focus-visible:outline-2 focus-visible:outline-[#78350F]"
              />
            </div>

            {validationError && (
              <p role="alert" className="text-xs text-[#9A3412] font-medium">
                {validationError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <span className="text-xs text-stone-600 font-mono tabular-nums">
                {analysis.wordCount} words · {analysis.paragraphCount} paragraphs · Est.{' '}
                {analysis.formattedDuration}
              </span>

              <button
                type="submit"
                className="px-5 py-3 min-h-[44px] bg-[#78350F] hover:bg-[#5F290B] text-[#FBF9F5] text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Convert to SRT & Open Studio
              </button>
            </div>
          </form>

          <aside className="lg:col-span-4 bg-[#FBF9F5] border border-stone-200 rounded-lg p-6 space-y-5">
            <div className="pb-4 border-b border-stone-200">
              <p className="text-xs uppercase tracking-[0.14em] text-stone-500 mb-1">
                Voice Direction Check
              </p>
              <div className="flex items-center gap-2 mt-2">
                {analysis.isCompliant ? (
                  <>
                    <CheckCircle2
                      className="w-4 h-4 text-[#14532D] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium text-[#14532D]">
                      Ready for reverent devotional narration
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle
                      className="w-4 h-4 text-[#9A3412] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium text-[#9A3412]">
                      {analysis.wordCount === 0
                        ? 'Enter script text to inspect'
                        : 'Delivery adjustments suggested'}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {analysis.findings.length === 0 && analysis.wordCount > 0 ? (
                <p className="text-sm text-stone-600 leading-relaxed">
                  No music cues, shouting, sales calls to action, or character-voice tags detected. Pause cues and calm devotional flow look steady.
                </p>
              ) : (
                analysis.findings.map((finding) => (
                  <div
                    key={finding.id}
                    className={`p-3.5 rounded-md border text-xs leading-relaxed ${
                      finding.severity === 'warning'
                        ? 'bg-[#FDF6F0] border-[#9A3412]/35 text-[#9A3412]'
                        : 'bg-[#F3EDE2] border-stone-200 text-stone-700'
                    }`}
                  >
                    <p className="font-semibold mb-1">{finding.rule}</p>
                    <p>{finding.message}</p>
                    {finding.snippet && (
                      <p className="mt-1.5 font-mono text-[11px] opacity-85">
                        Found: {finding.snippet}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <dl className="pt-4 border-t border-stone-200 divide-y divide-stone-200 text-xs">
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
              <div className="py-2 flex justify-between">
                <dt className="text-stone-500">Complete Thoughts (. / ।)</dt>
                <dd className="font-mono tabular-nums text-stone-900">
                  {analysis.completeThoughts}
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </section>
  );
};
