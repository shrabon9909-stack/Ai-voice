import React from 'react';

interface HeaderProps {
  onNavigate: (sectionId: string) => void;
  onPrimaryAction: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onNavigate,
  onPrimaryAction,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-stone-200">
      <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('top');
          }}
          className="font-display text-2xl font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-900"
        >
          Katha Vani
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
        >
          <a
            href="#srt-studio"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('srt-studio');
            }}
            className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            SRT Voiceover
          </a>
          <a
            href="#library"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('library');
            }}
            className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Story Archive
          </a>
          <a
            href="#voice-direction"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('voice-direction');
            }}
            className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Voice Direction
          </a>
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('studio');
            }}
            className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Script Drafter
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-4 py-2.5 min-h-[40px] text-sm font-medium text-[#FBF9F5] bg-[#78350F] hover:bg-[#5F290B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#78350F]"
          >
            SRT Studio
          </button>
        </div>
      </div>
    </header>
  );
};
