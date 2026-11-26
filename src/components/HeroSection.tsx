import React, { useState } from 'react';
import { BookOpen, FileText, Volume2 } from 'lucide-react';
import type { FaithStory } from '../data/stories';

interface HeroSectionProps {
  featuredStory: FaithStory;
  estimatedDuration: string;
  onOpenSrtStudio: () => void;
  onBrowseArchive: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  featuredStory,
  estimatedDuration,
  onOpenSrtStudio,
  onBrowseArchive,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section id="top" className="border-b border-stone-200 bg-[#FBF9F5]">
      <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-stone-500 mb-4">
                SRT Text-to-Speech Studio · Bengali Sanatan Storytelling
              </p>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.08] font-semibold text-stone-900 mb-5">
                SRT-Timed Devotional Voiceovers in Stillness
              </h1>

              <p className="text-base sm:text-lg text-stone-700 leading-relaxed max-w-xl mb-6">
                Upload or paste your <span className="font-mono text-sm">.srt</span> subtitle file to synthesize reverent Bengali-Hindu Puranic voiceovers—guided by warm elder-sister cadence, Sanskrit pronunciation, and exact timestamp alignment.
              </p>

              <div className="pt-4 border-t border-stone-200 mb-8">
                <p className="text-xs uppercase tracking-[0.14em] text-stone-500 mb-1.5">
                  Loaded Sample SRT · {featuredStory.number}
                </p>
                <p className="font-bengali text-xl font-medium text-stone-900 mb-1">
                  {featuredStory.titleBn}
                </p>
                <p className="text-sm text-stone-600">
                  {featuredStory.titleEn} ·{' '}
                  <span className="font-mono tabular-nums">{estimatedDuration}</span> at{' '}
                  <span className="font-mono tabular-nums">118 WPM</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenSrtStudio}
                className="inline-flex items-center gap-2.5 px-5 py-3 min-h-[44px] bg-[#78350F] hover:bg-[#5F290B] text-[#FBF9F5] text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#78350F]"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                <span>Open SRT Voiceover Studio</span>
              </button>

              <button
                type="button"
                onClick={onBrowseArchive}
                className="inline-flex items-center gap-2.5 px-5 py-3 min-h-[44px] border border-stone-300 bg-transparent hover:bg-[#F3EDE2] text-stone-800 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Sample Devotional SRTs</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <figure className="flex-1 flex flex-col bg-[#F3EDE2] border border-stone-200 rounded-lg overflow-hidden">
              <div className="relative flex-1 min-h-[280px] bg-stone-200">
                {!imgFailed ? (
                  <img
                    src={featuredStory.imageUrl}
                    alt={featuredStory.imageCaption}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full lg:h-full object-cover block"
                  />
                ) : (
                  <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EFE7D6] to-[#DFD3BD] text-stone-700">
                    <BookOpen className="w-8 h-8 mb-3 text-[#78350F]" aria-hidden="true" />
                    <p className="font-display text-xl text-stone-900">
                      {featuredStory.titleEn}
                    </p>
                    <p className="text-xs text-stone-600 mt-1">{featuredStory.era}</p>
                  </div>
                )}
              </div>
              <figcaption className="px-4 py-3 text-xs italic text-stone-600 border-t border-stone-200 bg-[#FBF9F5]">
                {featuredStory.imageCaption}
              </figcaption>
            </figure>
          </div>
        </div>

        <div className="mt-10 pt-8 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-stone-500 mb-1">
              Primary Output
            </p>
            <p className="text-sm font-medium text-stone-900">
              SRT-Timed WAV Voiceover
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-stone-500 mb-1">
              Cadence & Pace
            </p>
            <p className="text-sm font-medium text-stone-900 font-mono tabular-nums">
              110–125 WPM · Unhurried
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-stone-500 mb-1">
              Pronunciation
            </p>
            <p className="text-sm font-medium text-stone-900">
              Standard Bengali-Hindu & Sanskrit
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-stone-500 mb-1">
              Delivery Guardrail
            </p>
            <p className="text-sm font-medium text-stone-900">
              Narrator Voice Only · Peaceful Close
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
