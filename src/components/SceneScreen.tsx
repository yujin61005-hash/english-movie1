import { ArrowLeft, ArrowRight, Film, Palette } from 'lucide-react';
import { BEAT_ARTWORK } from '../data/presets';
import type { SceneConfig, VisualStyle } from '../types';

interface SceneScreenProps {
  scene: SceneConfig;
  isGenerating: boolean;
  errorMessage: string | null;
  onChangeScene: (next: SceneConfig) => void;
  onBack: () => void;
  onUsePresetStoryboard: () => void;
  onGenerateWithAI: () => void;
}

const STYLE_OPTIONS: Array<{
  id: VisualStyle;
  title: string;
  subtitle: string;
  previewImage: string;
}> = [
  {
    id: '2D animation',
    title: '2D Animation',
    subtitle: 'Warm webtoon & slice-of-life 2D illustration with soft pastel tones',
    previewImage: BEAT_ARTWORK['2D animation'].hook,
  },
  {
    id: 'live-action style',
    title: 'Live-Action Style',
    subtitle: 'Soft indie short-film look with natural morning daylight',
    previewImage: BEAT_ARTWORK['live-action style'].hook,
  },
];

export function SceneScreen({
  scene,
  isGenerating,
  errorMessage,
  onChangeScene,
  onBack,
  onUsePresetStoryboard,
  onGenerateWithAI,
}: SceneScreenProps) {
  const updateField = (field: keyof SceneConfig, value: string) => {
    onChangeScene({
      ...scene,
      [field]: value,
    });
  };

  return (
    <section className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#4F5D57]">
          Step 2 of 5 · Story Setting & Visual Style
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1C2421] sm:text-4xl text-balance">
          Set the scene and film style
        </h1>
        <p className="mt-3 text-base sm:text-lg leading-relaxed text-[#4F5D57] max-w-2xl">
          Describe where the story happens, who is in it, and pick your visual
          style. Characters, outfits, and colors stay consistent in every beat.
        </p>
      </div>

      <div className="space-y-6 rounded-2xl border border-[#E2E5DD] bg-white p-5 sm:p-8 shadow-xs">
        <div>
          <label
            htmlFor="scene-place"
            className="mb-2 block text-base font-semibold text-[#1C2421]"
          >
            Place
          </label>
          <input
            id="scene-place"
            type="text"
            value={scene.place}
            onChange={(e) => updateField('place', e.target.value)}
            placeholder="e.g. College dorm room and sunlit university hallway"
            className="min-h-[50px] w-full rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-4 py-3 text-base text-[#1C2421] focus:border-[#265347] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="scene-characters"
            className="mb-2 block text-base font-semibold text-[#1C2421]"
          >
            Characters
          </label>
          <input
            id="scene-characters"
            type="text"
            value={scene.characters}
            onChange={(e) => updateField('characters', e.target.value)}
            placeholder="e.g. Joon (cream hoodie & olive backpack) and Minji (sage cardigan)"
            className="min-h-[50px] w-full rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-4 py-3 text-base text-[#1C2421] focus:border-[#265347] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="scene-situation"
            className="mb-2 block text-base font-semibold text-[#1C2421]"
          >
            Situation
          </label>
          <textarea
            id="scene-situation"
            rows={3}
            value={scene.situation}
            onChange={(e) => updateField('situation', e.target.value)}
            placeholder="Describe what happens across the 30 seconds..."
            className="w-full rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-4 py-3 text-base leading-relaxed text-[#1C2421] focus:border-[#265347] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <span className="mb-3 block text-base font-semibold text-[#1C2421]">
            Style Menu
          </span>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {STYLE_OPTIONS.map((option) => {
              const isSelected = scene.style === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() =>
                    onChangeScene({
                      ...scene,
                      style: option.id,
                    })
                  }
                  aria-pressed={isSelected}
                  className={`group overflow-hidden rounded-2xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#265347] bg-[#F1F6F3] ring-2 ring-[#265347]/20'
                      : 'border-[#DCE0D6] bg-[#FAFAF7] hover:border-[#B6C2BA]'
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden bg-[#E5EAE4]">
                    <img
                      src={option.previewImage}
                      alt={`${option.title} preview`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-display text-lg font-bold text-[#1C2421]">
                        {option.id === '2D animation' ? (
                          <Palette className="h-5 w-5 text-[#265347]" aria-hidden="true" />
                        ) : (
                          <Film className="h-5 w-5 text-[#265347]" aria-hidden="true" />
                        )}
                        {option.title}
                      </span>
                      <span
                        className={`text-sm font-semibold ${
                          isSelected ? 'text-[#265347]' : 'text-[#73807A]'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Choose'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#52605A]">
                      {option.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-[#F3C5C5] bg-[#FDF2F2] p-4 text-base font-medium text-[#9B1C1C]"
        >
          {errorMessage}
        </div>
      )}

      <div className="mt-8 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[#D4DBD1] bg-white px-6 py-3.5 text-base font-semibold text-[#303B36] hover:bg-[#F2F5F0] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back</span>
        </button>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            disabled={isGenerating}
            onClick={onGenerateWithAI}
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[#265347] bg-white px-6 py-3.5 text-base font-semibold text-[#265347] hover:bg-[#F1F6F3] transition-colors cursor-pointer disabled:opacity-50"
          >
            <span>
              {isGenerating ? 'Writing Fresh Script...' : 'Write Fresh AI Script'}
            </span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onUsePresetStoryboard}
            className="inline-flex min-h-[54px] items-center justify-center gap-3 rounded-2xl bg-[#265347] px-8 py-3.5 text-lg font-semibold text-white hover:bg-[#1E4339] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
          >
            <span>Next: Open Storyboard</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
