import { ArrowLeft, ArrowRight, CheckCircle2, FileText } from 'lucide-react';
import { FILM_CREDIT } from '../data/presets';
import type {
  BeatAudioData,
  ExpressionItem,
  StoryboardBeat,
  VisualStyle,
} from '../types';
import { VideoEngine } from './VideoEngine';

interface FinalScreenProps {
  beats: StoryboardBeat[];
  expressions: ExpressionItem[];
  style: VisualStyle;
  audioMap: Record<string, BeatAudioData>;
  voiceMode: 'gemini' | 'browser';
  onBack: () => void;
  onStartOver: () => void;
  onNextQuiz?: () => void;
}

export function FinalScreen({
  beats,
  expressions,
  style,
  audioMap,
  voiceMode,
  onBack,
  onStartOver,
  onNextQuiz,
}: FinalScreenProps) {
  const handleDownloadNotes = () => {
    const lines: string[] = [
      'TheExamPanic — 30-Second English Short Film & Study Notes',
      `Style: ${style}`,
      FILM_CREDIT,
      '',
      '=== Expressions Learned ===',
      ...expressions
        .filter((e) => e.expression.trim().length > 0)
        .map(
          (e, i) =>
            `${i + 1}. ${e.expression} — ${e.koreanMeaning} (${e.movie})`,
        ),
      '',
      '=== 30-Second Storyboard Script ===',
      ...beats.flatMap((b) => [
        `[${b.timeRange} · ${b.label}]`,
        `Scene: ${b.sceneDescription}`,
        ...b.lines.map((l) => `${l.speaker}: "${l.text}"`),
        '',
      ]),
    ];

    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'TheExamPanic-study-notes.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#4F5D57]">
          Step 5 of 5 · Screening Room
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1C2421] sm:text-4xl text-balance">
          Your 30-second English short film is ready
        </h1>
        <p className="mt-2 text-base sm:text-lg text-[#4F5D57] max-w-2xl">
          Watch the complete film with natural English voice and burned-in
          subtitles, or download a copy to review anytime.
        </p>
      </div>

      <VideoEngine
        beats={beats}
        style={style}
        audioMap={audioMap}
        voiceMode={voiceMode}
        showBeatSelectors={false}
        showDownloadButton={true}
      />

      {/* Study Review & Credit Card */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-[#E2E5DD] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-xl font-bold text-[#1C2421]">
              Expressions Featured in Your Film
            </h2>
            <button
              type="button"
              onClick={handleDownloadNotes}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D4DBD1] bg-[#FAFAF7] px-4 py-2 text-sm font-semibold text-[#265347] hover:bg-[#EEF1EA] transition-colors cursor-pointer"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Save Study Notes (.txt)</span>
            </button>
          </div>

          <ul className="divide-y divide-[#ECEEE8]">
            {expressions
              .filter((e) => e.expression.trim().length > 0)
              .map((item) => (
                <li
                  key={item.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2
                      className="h-5 w-5 shrink-0 text-[#265347]"
                      aria-hidden="true"
                    />
                    <span className="text-base font-semibold text-[#1C2421]">
                      {item.expression}
                    </span>
                  </div>
                  <div className="pl-7 sm:pl-0 text-sm sm:text-base text-[#52605A]">
                    <span>{item.koreanMeaning}</span>
                    {item.movie.trim() && (
                      <>
                        <span aria-hidden="true" className="mx-2">
                          ·
                        </span>
                        <span>{item.movie}</span>
                      </>
                    )}
                  </div>
                </li>
              ))}
          </ul>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#E2E5DD] bg-white p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-[#5A6560]">Film Credit</p>
            <p className="mt-2 font-display text-xl font-bold text-[#1C2421] leading-snug">
              {FILM_CREDIT}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#52605A]">
              Family-friendly original short film generated with consistent
              characters, outfits, and calm palette across all 4 beats.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartOver}
            className="min-h-[48px] w-full rounded-xl border border-[#D4DBD1] bg-[#FAFAF7] px-4 py-3 text-base font-semibold text-[#303B36] hover:bg-[#EEF1EA] transition-colors cursor-pointer"
          >
            Create Another Short Film
          </button>
        </div>
      </div>

      <div className="mt-8 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[#D4DBD1] bg-white px-6 py-3.5 text-base font-semibold text-[#303B36] hover:bg-[#F2F5F0] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back to Video Clips</span>
        </button>

        {onNextQuiz && (
          <button
            type="button"
            onClick={onNextQuiz}
            className="inline-flex min-h-[56px] items-center justify-center gap-3 rounded-2xl bg-[#265347] px-8 py-4 text-lg font-semibold text-white hover:bg-[#1E4339] transition-colors shadow-sm cursor-pointer"
          >
            <span>Next: Review Quiz</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
