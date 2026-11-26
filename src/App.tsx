import { useMemo, useState } from 'react';
import { CURATED_STORIES, type FaithStory } from './data/stories';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { SrtVoiceoverStudio } from './components/SrtVoiceoverStudio';
import { StoryLibrary } from './components/StoryLibrary';
import { VoiceDirectionPanel } from './components/VoiceDirectionPanel';
import { ScriptStudio } from './components/ScriptStudio';
import { analyzeNarrationScript } from './utils/voiceDirection';

export default function App() {
  const [stories, setStories] = useState<FaithStory[]>(CURATED_STORIES);
  const [selectedStoryId, setSelectedStoryId] = useState<string>(
    CURATED_STORIES[0].id
  );
  const [activeSrtText, setActiveSrtText] = useState<string>(
    CURATED_STORIES[0].srtText
  );
  const [activeSrtTitle, setActiveSrtTitle] = useState<string>(
    CURATED_STORIES[0].titleEn
  );

  const featuredStory = CURATED_STORIES[0];
  const featuredDuration = useMemo(() => {
    const text = featuredStory.paragraphs.map((p) => p.textBn).join('\n\n');
    return analyzeNarrationScript(text, 118).formattedDuration;
  }, [featuredStory]);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectSampleStory = (story: FaithStory) => {
    setSelectedStoryId(story.id);
    setActiveSrtText(story.srtText);
    setActiveSrtTitle(story.titleEn);
    scrollToSection('srt-studio');
  };

  const handleLoadCustomSrt = (
    titleEn: string,
    srtText: string,
    customStory: FaithStory
  ) => {
    setStories((prev) => {
      const withoutPrevCustom = prev.filter((s) => !s.id.startsWith('custom-'));
      return [customStory, ...withoutPrevCustom];
    });
    setSelectedStoryId(customStory.id);
    setActiveSrtTitle(titleEn);
    setActiveSrtText(srtText);
    scrollToSection('srt-studio');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-stone-900">
      <Header
        onNavigate={scrollToSection}
        onPrimaryAction={() => scrollToSection('srt-studio')}
      />

      <main className="flex-1">
        <HeroSection
          featuredStory={featuredStory}
          estimatedDuration={featuredDuration}
          onOpenSrtStudio={() => scrollToSection('srt-studio')}
          onBrowseArchive={() => scrollToSection('library')}
        />

        <SrtVoiceoverStudio
          srtText={activeSrtText}
          activeTitle={activeSrtTitle}
          sampleStories={stories}
          selectedStoryId={selectedStoryId}
          onChangeSrtText={(next) => {
            setActiveSrtText(next);
            setActiveSrtTitle('Custom SRT Script');
          }}
          onSelectSampleStory={handleSelectSampleStory}
        />

        <StoryLibrary
          stories={stories}
          selectedStoryId={selectedStoryId}
          onSelectStory={handleSelectSampleStory}
        />

        <VoiceDirectionPanel />

        <ScriptStudio onLoadCustomSrt={handleLoadCustomSrt} />
      </main>

      <footer className="border-t border-stone-200 bg-[#FBF9F5]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
          <p>
            Katha Vani — Bengali Hindu devotional storytelling and SRT-timed text-to-speech studio.
          </p>
          <p className="italic">
            Closed in stillness, without noise or haste.
          </p>
        </div>
      </footer>
    </div>
  );
}
