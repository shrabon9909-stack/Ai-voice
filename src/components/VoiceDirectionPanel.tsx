import React from 'react';
import { VOICE_DIRECTION_SPEC } from '../utils/voiceDirection';

export const VoiceDirectionPanel: React.FC = () => {
  return (
    <section id="voice-direction" className="scroll-mt-24 border-b border-stone-200 bg-[#F3EDE2]/55">
      <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
        <div className="max-w-2xl mb-10">
          <p className="text-xs uppercase tracking-[0.18em] text-stone-500 mb-2">
            Narrator Specification
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900 mb-3">
            Voice Direction & Reverence Guide
          </h2>
          <p className="text-base text-stone-700 leading-relaxed">
            {VOICE_DIRECTION_SPEC.role}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 bg-[#FBF9F5] border border-stone-200 rounded-lg p-6">
            <h3 className="font-display text-2xl font-semibold text-stone-900 pb-3 border-b border-stone-200 mb-4">
              Voice Profile
            </h3>
            <dl className="divide-y divide-stone-200 text-sm">
              <div className="py-3 grid grid-cols-3 gap-4">
                <dt className="text-stone-500 font-medium">Gender</dt>
                <dd className="col-span-2 text-stone-900">{VOICE_DIRECTION_SPEC.gender}</dd>
              </div>
              <div className="py-3 grid grid-cols-3 gap-4">
                <dt className="text-stone-500 font-medium">Timbre</dt>
                <dd className="col-span-2 text-stone-900 leading-relaxed">
                  {VOICE_DIRECTION_SPEC.timbre}
                </dd>
              </div>
              <div className="py-3 grid grid-cols-3 gap-4">
                <dt className="text-stone-500 font-medium">Pitch</dt>
                <dd className="col-span-2 text-stone-900">{VOICE_DIRECTION_SPEC.pitch}</dd>
              </div>
              <div className="py-3 grid grid-cols-3 gap-4">
                <dt className="text-stone-500 font-medium">Pace</dt>
                <dd className="col-span-2 text-stone-900 leading-relaxed">
                  <span className="font-mono tabular-nums">110–125 WPM</span> — Slow and unhurried, leaving clear pauses after names, sacred terms, and key moments.
                </dd>
              </div>
              <div className="py-3 grid grid-cols-3 gap-4">
                <dt className="text-stone-500 font-medium">Energy</dt>
                <dd className="col-span-2 text-stone-900">{VOICE_DIRECTION_SPEC.energy}</dd>
              </div>
              <div className="py-3 grid grid-cols-3 gap-4">
                <dt className="text-stone-500 font-medium">Emotion</dt>
                <dd className="col-span-2 text-stone-900 leading-relaxed">
                  {VOICE_DIRECTION_SPEC.emotion}
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div className="bg-[#FBF9F5] border border-stone-200 rounded-lg p-6">
              <h3 className="font-display text-2xl font-semibold text-stone-900 pb-3 border-b border-stone-200 mb-4">
                Language, Punctuation & Reverence
              </h3>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="font-medium text-stone-900">Pronunciation</dt>
                  <dd className="text-stone-700 leading-relaxed mt-0.5">
                    {VOICE_DIRECTION_SPEC.pronunciation}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-stone-900">Reverence & Narrator Rule</dt>
                  <dd className="text-stone-700 leading-relaxed mt-0.5">
                    {VOICE_DIRECTION_SPEC.respect}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-stone-900">Punctuation Cues</dt>
                  <dd className="text-stone-700 leading-relaxed mt-1 space-y-1">
                    <p>{VOICE_DIRECTION_SPEC.punctuationCues.ellipsis}</p>
                    <p>{VOICE_DIRECTION_SPEC.punctuationCues.comma}</p>
                    <p>{VOICE_DIRECTION_SPEC.punctuationCues.period}</p>
                  </dd>
                </div>
              </dl>
            </div>

            <div className="bg-[#FBF9F5] border border-stone-200 rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <h4 className="text-xs uppercase tracking-[0.14em] text-[#14532D] font-semibold mb-3">
                  Delivery Principles
                </h4>
                <ul className="space-y-2 text-sm text-stone-700 leading-relaxed">
                  {VOICE_DIRECTION_SPEC.doRules.map((rule) => (
                    <li key={rule}>· {rule}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-xs uppercase tracking-[0.14em] text-[#78350F] font-semibold mb-3">
                  Strictly Avoided
                </h4>
                <ul className="space-y-2 text-sm text-stone-700 leading-relaxed">
                  {VOICE_DIRECTION_SPEC.doNotRules.map((rule) => (
                    <li key={rule}>· {rule}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
