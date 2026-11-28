import { Fragment, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { BEAT_ARTWORK } from '../data/presets';
import type {
  DialogueLine,
  ExpressionItem,
  StoryboardBeat,
  VisualStyle,
} from '../types';
import {
  countBeatWords,
  countTotalWords,
  findMatchedExpressions,
  getBeatFullText,
  getMissingExpressions,
} from '../utils/storyboardUtils';

interface StoryboardScreenProps {
  beats: StoryboardBeat[];
  expressions: ExpressionItem[];
  style: VisualStyle;
  regeneratingBeatId: StoryboardBeat['id'] | null;
  errorMessage: string | null;
  onUpdateBeat: (updated: StoryboardBeat) => void;
  onRegenerateBeat: (beat: StoryboardBeat) => void;
  onBack: () => void;
  onNext: () => void;
}

function HighlightedText({
  text,
  targets,
}: {
  text: string;
  targets: string[];
}) {
  const cleanTargets = targets
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
    .sort((a, b) => b.length - a.length);

  if (cleanTargets.length === 0) {
    return <>{text}</>;
  }

  const escaped = cleanTargets.map((t) =>
    t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  const regex = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, index) => {
        const isMatch = cleanTargets.includes(part);
        if (isMatch) {
          return (
            <mark
              key={`${part}-${index}`}
              className="rounded-md bg-[#FDECC8] px-1.5 py-0.5 font-semibold text-[#7A4B08]"
            >
              {part}
            </mark>
          );
        }
        return <Fragment key={`${index}-${part.slice(0, 6)}`}>{part}</Fragment>;
      })}
    </>
  );
}

export function StoryboardScreen({
  beats,
  expressions,
  style,
  regeneratingBeatId,
  errorMessage,
  onUpdateBeat,
  onRegenerateBeat,
  onBack,
  onNext,
}: StoryboardScreenProps) {
  const [editingBeatId, setEditingBeatId] = useState<StoryboardBeat['id'] | null>(
    null,
  );
  const [draftDescription, setDraftDescription] = useState('');
  const [draftLines, setDraftLines] = useState<DialogueLine[]>([]);

  const totalWords = countTotalWords(beats);
  const isWordCountInRange = totalWords >= 60 && totalWords <= 70;
  const missingExpressions = getMissingExpressions(beats, expressions);
  const expressionStrings = expressions
    .map((e) => e.expression.trim())
    .filter(Boolean);

  const startEditing = (beat: StoryboardBeat) => {
    setEditingBeatId(beat.id);
    setDraftDescription(beat.sceneDescription);
    setDraftLines(beat.lines.map((l) => ({ ...l })));
  };

  const cancelEditing = () => {
    setEditingBeatId(null);
    setDraftDescription('');
    setDraftLines([]);
  };

  const saveEditing = (beat: StoryboardBeat) => {
    const cleanedLines = draftLines
      .map((l) => ({ ...l, text: l.text.trim() }))
      .filter((l) => l.text.length > 0);

    const combined = cleanedLines.map((l) => l.text).join(' ');
    const matched = findMatchedExpressions(combined, expressions);

    onUpdateBeat({
      ...beat,
      sceneDescription: draftDescription.trim() || beat.sceneDescription,
      lines: cleanedLines.length > 0 ? cleanedLines : beat.lines,
      usedExpressions: matched,
    });
    setEditingBeatId(null);
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-[#4F5D57]">
            Step 3 of 5 · 30-Second Storyboard ({style})
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1C2421] sm:text-4xl text-balance">
            Review & fine-tune your 4 beats
          </h1>
          <p className="mt-2 text-base sm:text-lg text-[#4F5D57] max-w-2xl">
            Every typed expression is highlighted below. Edit any beat directly
            or regenerate a beat with AI while keeping your word count around
            60–70 words.
          </p>
        </div>

        {/* Clean unboxed word counter summary */}
        <div className="rounded-2xl border border-[#DCE0D6] bg-white px-5 py-4 shrink-0">
          <p className="text-xs font-semibold text-[#5A6560]">
            Total Spoken Words (Target 60–70)
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <span className="font-mono text-2xl font-bold text-[#1C2421] tabular-nums">
              {totalWords} words
            </span>
            <span aria-hidden="true" className="text-[#B8C0BB]">
              ·
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                isWordCountInRange ? 'text-[#265347]' : 'text-[#B4690E]'
              }`}
            >
              {isWordCountInRange ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  On target
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {totalWords < 60 ? 'Under 60 words' : 'Over 70 words'}
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {missingExpressions.length > 0 && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-[#F0D39A] bg-[#FEF9EC] p-5 text-[#7A4B08]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-6 w-6 shrink-0 text-[#B4690E]"
              aria-hidden="true"
            />
            <div>
              <p className="text-base font-semibold">
                Missing exact expression match:
              </p>
              <p className="mt-1 text-base">
                Make sure these typed expressions appear verbatim in your beats:{' '}
                <span className="font-semibold">
                  {missingExpressions.map((e) => `"${e.expression}"`).join(', ')}
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-[#F3C5C5] bg-[#FDF2F2] p-4 text-base font-medium text-[#9B1C1C]"
        >
          {errorMessage}
        </div>
      )}

      <div className="space-y-6">
        {beats.map((beat, idx) => {
          const isEditing = editingBeatId === beat.id;
          const isRegenerating = regeneratingBeatId === beat.id;
          const beatWords = countBeatWords(beat);
          const matchedInBeat = findMatchedExpressions(
            getBeatFullText(beat),
            expressions,
          );
          const artwork = BEAT_ARTWORK[style][beat.id];

          return (
            <article
              key={beat.id}
              className="overflow-hidden rounded-2xl border border-[#E2E5DD] bg-white shadow-xs"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Preview Artwork */}
                <div className="lg:col-span-4 bg-[#E9ECE6]">
                  <div className="aspect-video lg:h-full w-full overflow-hidden">
                    <img
                      src={artwork}
                      alt={`${beat.label} scene preview`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>

                {/* Beat Details & Controls */}
                <div className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#4F5D57]">
                        <span className="font-display text-lg font-bold text-[#1C2421]">
                          Beat {idx + 1}: {beat.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {beat.timeRange}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {beatWords} words
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {!isEditing && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditing(beat)}
                              disabled={isRegenerating}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-3.5 py-2 text-sm font-semibold text-[#303B36] hover:bg-[#EEF1EA] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRegenerateBeat(beat)}
                              disabled={isRegenerating}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-3.5 py-2 text-sm font-semibold text-[#265347] hover:bg-[#EBF2EE] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-4 w-4 ${
                                  isRegenerating ? 'animate-spin' : ''
                                }`}
                                aria-hidden="true"
                              />
                              <span>
                                {isRegenerating
                                  ? 'Regenerating...'
                                  : 'Regenerate Beat'}
                              </span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="mt-4 space-y-4">
                        <div>
                          <label className="mb-1.5 block text-sm font-semibold text-[#2C3531]">
                            Scene Description
                          </label>
                          <textarea
                            rows={2}
                            value={draftDescription}
                            onChange={(e) =>
                              setDraftDescription(e.target.value)
                            }
                            className="w-full rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-3.5 py-2.5 text-base text-[#1C2421] focus:border-[#265347] focus:bg-white focus:outline-none"
                          />
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-[#2C3531]">
                              English Lines & Subtitles
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftLines([
                                  ...draftLines,
                                  { speaker: 'Student', text: '' },
                                ])
                              }
                              className="inline-flex min-h-[38px] items-center gap-1 text-sm font-semibold text-[#265347] hover:underline cursor-pointer"
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                              Add line
                            </button>
                          </div>

                          {draftLines.map((line, lIdx) => (
                            <div
                              key={lIdx}
                              className="flex flex-col sm:flex-row gap-2"
                            >
                              <select
                                aria-label="Speaker"
                                value={line.speaker}
                                onChange={(e) => {
                                  const next = [...draftLines];
                                  next[lIdx] = {
                                    ...line,
                                    speaker:
                                      e.target.value === 'Friend'
                                        ? 'Friend'
                                        : 'Student',
                                  };
                                  setDraftLines(next);
                                }}
                                className="min-h-[44px] rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-3 py-2 text-sm font-semibold text-[#1C2421] focus:border-[#265347] focus:outline-none"
                              >
                                <option value="Student">Student</option>
                                <option value="Friend">Friend (Minji)</option>
                              </select>

                              <input
                                type="text"
                                value={line.text}
                                onChange={(e) => {
                                  const next = [...draftLines];
                                  next[lIdx] = { ...line, text: e.target.value };
                                  setDraftLines(next);
                                }}
                                className="min-h-[44px] flex-1 rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-3.5 py-2 text-base text-[#1C2421] focus:border-[#265347] focus:bg-white focus:outline-none"
                              />

                              {draftLines.length > 1 && (
                                <button
                                  type="button"
                                  aria-label="Remove line"
                                  onClick={() =>
                                    setDraftLines(
                                      draftLines.filter((_, i) => i !== lIdx),
                                    )
                                  }
                                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#707C76] hover:bg-[#F5F6F2] hover:text-[#B42318] cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="min-h-[44px] rounded-xl border border-[#D6DCD3] px-4 py-2 text-sm font-semibold text-[#44504A] hover:bg-[#F4F5F0] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditing(beat)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#265347] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E4339] cursor-pointer"
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Save Beat</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-4">
                        <p className="text-base leading-relaxed text-[#4F5D57]">
                          {beat.sceneDescription}
                        </p>

                        <div className="space-y-2 rounded-xl bg-[#F8F9F6] p-4 border border-[#EAEDE6]">
                          <p className="text-xs font-semibold text-[#5E6B65]">
                            English Lines & Burned-in Subtitles
                          </p>
                          {beat.lines.map((line, lIdx) => (
                            <p
                              key={lIdx}
                              className="text-base sm:text-lg leading-relaxed text-[#1C2421]"
                            >
                              <span className="font-semibold text-[#265347]">
                                {line.speaker}:
                              </span>{' '}
                              <HighlightedText
                                text={line.text}
                                targets={expressionStrings}
                              />
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Clean unboxed expression check footer */}
                  <div className="border-t border-[#ECEEE8] pt-3 text-sm text-[#52605A]">
                    <span className="font-semibold text-[#303B36]">
                      Expressions used:
                    </span>{' '}
                    {matchedInBeat.length > 0 ? (
                      matchedInBeat.join(' · ')
                    ) : (
                      <span className="text-[#9B1C1C]">
                        None matched in this beat yet
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[#D4DBD1] bg-white px-6 py-3.5 text-base font-semibold text-[#303B36] hover:bg-[#F2F5F0] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back to Scene</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="inline-flex min-h-[56px] items-center justify-center gap-3 rounded-2xl bg-[#265347] px-8 py-4 text-lg font-semibold text-white hover:bg-[#1E4339] transition-colors shadow-sm cursor-pointer"
        >
          <span>Next: Generate Voice & Video</span>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
