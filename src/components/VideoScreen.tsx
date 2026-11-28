import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import type { BeatAudioData, StoryboardBeat, VisualStyle } from '../types';
import { VideoEngine } from './VideoEngine';

interface VideoScreenProps {
  beats: StoryboardBeat[];
  style: VisualStyle;
  audioMap: Record<string, BeatAudioData>;
  voiceMode: 'gemini' | 'browser';
  isGeneratingAudio: boolean;
  audioProgressLabel: string;
  audioError: string | null;
  onGenerateVoices: () => void;
  onSwitchVoiceMode: (mode: 'gemini' | 'browser') => void;
  onBack: () => void;
  onNext: () => void;
}

export function VideoScreen({
  beats,
  style,
  audioMap,
  voiceMode,
  isGeneratingAudio,
  audioProgressLabel,
  audioError,
  onGenerateVoices,
  onSwitchVoiceMode,
  onBack,
  onNext,
}: VideoScreenProps) {
  const readyCount = beats.filter((b) => Boolean(audioMap[b.id])).length;
  const allVoicesReady = readyCount === beats.length;

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-[#4F5D57]">
            Step 4 of 5 · Voice & Animated Clips ({style})
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1C2421] sm:text-4xl text-balance">
            Preview your 4 clips in order
          </h1>
          <p className="mt-2 text-base sm:text-lg text-[#4F5D57] max-w-2xl">
            Each beat is rendered in {style} with consistent characters, natural
            English voice, and white bold subtitles synced word for word.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isGeneratingAudio}
            onClick={() => {
              onSwitchVoiceMode('gemini');
              onGenerateVoices();
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#D4DBD1] bg-white px-5 py-2.5 text-base font-semibold text-[#265347] hover:bg-[#F2F5F0] transition-colors cursor-pointer disabled:opacity-50"
          >
            {isGeneratingAudio ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>{audioProgressLabel || 'Generating Voice...'}</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
                <span>
                  {allVoicesReady ? 'Regenerate Voices' : 'Retry Gemini Voice'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Voice readiness & mode bar */}
      <div className="mb-6 rounded-2xl border border-[#E2E5DD] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-base font-semibold text-[#1C2421]">
            <Volume2 className="h-5 w-5 text-[#265347]" aria-hidden="true" />
            <span>
              {voiceMode === 'browser'
                ? 'Browser English Voice Active'
                : `Gemini English Voiceover (${readyCount}/${beats.length} clips ready)`}
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#F2F4EE] p-1">
            <button
              type="button"
              onClick={() => onSwitchVoiceMode('gemini')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                voiceMode === 'gemini'
                  ? 'bg-white text-[#1C2421] shadow-xs'
                  : 'text-[#5A6560] hover:text-[#1C2421]'
              }`}
            >
              Gemini Voice
            </button>
            <button
              type="button"
              onClick={() => onSwitchVoiceMode('browser')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                voiceMode === 'browser'
                  ? 'bg-white text-[#1C2421] shadow-xs'
                  : 'text-[#5A6560] hover:text-[#1C2421]'
              }`}
            >
              Browser Voice
            </button>
          </div>
        </div>

        {voiceMode === 'gemini' && (
          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[#ECEEE8] pt-3 text-sm font-medium text-[#52605A]">
            {beats.map((b, idx) => {
              const ready = Boolean(audioMap[b.id]);
              return (
                <span key={b.id} className="inline-flex items-center gap-1.5">
                  {ready ? (
                    <CheckCircle2
                      className="h-4 w-4 text-[#265347]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Loader2
                      className={`h-4 w-4 ${
                        isGeneratingAudio
                          ? 'animate-spin text-[#B4690E]'
                          : 'text-[#A0AAA4]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    Clip {idx + 1}: {b.label}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {audioError && voiceMode === 'gemini' && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-[#F0D39A] bg-[#FEF9EC] p-5 text-[#7A4B08]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-6 w-6 shrink-0 text-[#B4690E]"
                aria-hidden="true"
              />
              <p className="text-base font-medium leading-relaxed">
                {audioError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSwitchVoiceMode('browser')}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-xl bg-[#265347] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E4339] transition-colors cursor-pointer whitespace-nowrap"
            >
              Use Browser English Voice
            </button>
          </div>
        </div>
      )}

      <VideoEngine
        beats={beats}
        style={style}
        audioMap={audioMap}
        voiceMode={voiceMode}
        showBeatSelectors={true}
        showDownloadButton={false}
      />

      <div className="mt-8 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[#D4DBD1] bg-white px-6 py-3.5 text-base font-semibold text-[#303B36] hover:bg-[#F2F5F0] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back to Storyboard</span>
        </button>

        <button
          type="button"
          disabled={isGeneratingAudio}
          onClick={onNext}
          className="inline-flex min-h-[56px] items-center justify-center gap-3 rounded-2xl bg-[#265347] px-8 py-4 text-lg font-semibold text-white hover:bg-[#1E4339] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
        >
          <span>Next: Final Film & Download</span>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
