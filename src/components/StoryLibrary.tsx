import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { FaithStory } from '../data/stories';
import { analyzeNarrationScript } from '../utils/voiceDirection';

interface StoryLibraryProps {
  stories: FaithStory[];
  selectedStoryId: string;
  onSelectStory: (story: FaithStory) => void;
}

export const StoryLibrary: React.FC<StoryLibraryProps> = ({
  stories,
  selectedStoryId,
  onSelectStory,
}) => {
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [activeTheme, setActiveTheme] = useState<string>('All');

  const themes = ['All', ...Array.from(new Set(stories.map((s) => s.theme)))];
  const visibleStories =
    activeTheme === 'All' ? stories : stories.filter((s) => s.theme === activeTheme);

  return (
    <section
      id="library"
      className="scroll-mt-24 border-b border-stone-200 bg-[#FBF9F5]"
    >
      <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-stone-200 mb-8">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-stone-500 mb-2">
              Curated Sanatan Anthology
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900">
              Puranic & Devotional Story Archive
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Filter stories by theme"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EDE2] rounded-md border border-stone-200"
          >
            {themes.map((theme) => {
              const active = activeTheme === theme;
              return (
                <button
                  key={theme}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTheme(theme)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#FBF9F5] text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {theme}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {visibleStories.map((story) => {
            const isSelected = story.id === selectedStoryId;
            const fullText = story.paragraphs.map((p) => p.textBn).join('\n\n');
            const stats = analyzeNarrationScript(fullText);
            const imgBroken = Boolean(brokenIds[story.id]);

            return (
              <article
                key={story.id}
                className={`flex flex-col rounded-lg border transition-colors overflow-hidden ${
                  isSelected
                    ? 'border-[#78350F] bg-[#F3EDE2]'
                    : 'border-stone-200 bg-[#FBF9F5] hover:bg-[#F7F3EB]'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-stone-200 overflow-hidden border-b border-stone-200">
                  {!imgBroken ? (
                    <img
                      src={story.imageUrl}
                      alt={story.titleEn}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenIds((prev) => ({ ...prev, [story.id]: true }))
                      }
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#EFE7D6] to-[#DFD3BD] text-stone-700">
                      <BookOpen className="w-6 h-6 mb-2 text-[#78350F]" aria-hidden="true" />
                      <span className="text-xs font-medium">{story.titleEn}</span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-stone-500 mb-2 flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono tabular-nums">{story.number}</span>
                      <span aria-hidden="true">·</span>
                      <span>{story.era}</span>
                      <span aria-hidden="true">·</span>
                      <span>{story.theme}</span>
                    </div>

                    <h3 className="font-bengali text-lg font-semibold text-stone-900 leading-snug mb-1">
                      {story.titleBn}
                    </h3>

                    <p className="font-display text-lg font-medium text-stone-800 mb-2">
                      {story.titleEn}
                    </p>

                    <p className="text-sm text-stone-600 leading-relaxed mb-4">
                      {story.subtitle}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-stone-200 flex items-center justify-between gap-3">
                    <span className="text-xs text-stone-600 font-mono tabular-nums">
                      {stats.formattedDuration} · {stats.reflectivePauses} pauses
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectStory(story)}
                      aria-label={`Load ${story.titleEn} SRT`}
                      className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-[#78350F] text-[#FBF9F5]'
                          : 'border border-stone-300 text-stone-800 hover:bg-[#F3EDE2]'
                      }`}
                    >
                      {isSelected ? 'Loaded in Studio' : 'Load SRT'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
