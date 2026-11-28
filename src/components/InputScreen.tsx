import { AlertTriangle, ArrowRight, Plus, Trash2 } from 'lucide-react';
import type { ExpressionItem } from '../types';

interface InputScreenProps {
  expressions: ExpressionItem[];
  onChangeExpressions: (next: ExpressionItem[]) => void;
  onNext: () => void;
}

export function InputScreen({
  expressions,
  onChangeExpressions,
  onNext,
}: InputScreenProps) {
  const filledExpressions = expressions.filter(
    (item) => item.expression.trim().length > 0,
  );
  const uniqueMovies = Array.from(
    new Set(
      filledExpressions
        .map((item) => item.movie.trim().toLowerCase())
        .filter((m) => m.length > 0),
    ),
  );

  const hasEnoughExpressions = filledExpressions.length >= 5;
  const hasEnoughMovies = uniqueMovies.length >= 2;
  const isReady = hasEnoughExpressions && hasEnoughMovies;

  const handleFieldChange = (
    id: string,
    field: keyof Omit<ExpressionItem, 'id'>,
    value: string,
  ) => {
    onChangeExpressions(
      expressions.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  };

  const handleAddRow = () => {
    onChangeExpressions([
      ...expressions,
      {
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        expression: '',
        koreanMeaning: '',
        movie: '',
      },
    ]);
  };

  const handleRemoveRow = (id: string) => {
    if (expressions.length <= 1) return;
    onChangeExpressions(expressions.filter((item) => item.id !== id));
  };

  return (
    <section className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#4F5D57]">
          Step 1 of 5 · Movie English Expressions
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1C2421] sm:text-4xl text-balance">
          Collect your movie expressions
        </h1>
        <p className="mt-3 text-base sm:text-lg leading-relaxed text-[#4F5D57] max-w-2xl">
          Enter at least 5 English expressions from 2 or more movies. Every
          expression will be used in your 30-second animated short film exactly as
          you typed it.
        </p>
      </div>

      {/* Warning banner when fewer than 5 expressions or only 1 movie */}
      {(!hasEnoughExpressions || !hasEnoughMovies) && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-[#F0D39A] bg-[#FEF9EC] p-5 text-[#7A4B08]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-6 w-6 shrink-0 text-[#B4690E]"
              aria-hidden="true"
            />
            <div className="space-y-1.5 text-base font-medium">
              {!hasEnoughExpressions && (
                <p>
                  Please enter at least 5 English expressions (currently{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {filledExpressions.length}/5
                  </span>
                  ).
                </p>
              )}
              {!hasEnoughMovies && (
                <p>
                  Please include expressions from at least 2 different movies
                  (currently{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {uniqueMovies.length}
                  </span>{' '}
                  {uniqueMovies.length === 1 ? 'movie' : 'movies'}).
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Summary line without pill enclosures */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm font-medium text-[#52605A]">
        <div className="flex items-center gap-2">
          <span className="tabular-nums">
            {filledExpressions.length} expressions filled
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {uniqueMovies.length} unique movies
          </span>
        </div>
        <button
          type="button"
          onClick={handleAddRow}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D4DBD1] bg-white px-4 py-2 text-sm font-semibold text-[#265347] hover:bg-[#F2F5F0] transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Expression</span>
        </button>
      </div>

      <div className="space-y-4">
        {expressions.map((item, idx) => (
          <div
            key={item.id}
            className="rounded-2xl border border-[#E2E5DD] bg-white p-5 sm:p-6 shadow-xs"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#4F5D57] tabular-nums">
                Expression {idx + 1}
              </span>
              {expressions.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveRow(item.id)}
                  aria-label={`Remove expression ${idx + 1}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#707C76] hover:bg-[#F5F6F2] hover:text-[#B42318] transition-colors cursor-pointer"
                >
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label
                  htmlFor={`expr-${item.id}`}
                  className="mb-1.5 block text-sm font-semibold text-[#2C3531]"
                >
                  English expression
                </label>
                <input
                  id={`expr-${item.id}`}
                  type="text"
                  value={item.expression}
                  onChange={(e) =>
                    handleFieldChange(item.id, 'expression', e.target.value)
                  }
                  placeholder="e.g. Get it together"
                  className="min-h-[48px] w-full rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-4 py-3 text-base font-medium text-[#1C2421] placeholder:text-[#98A39D] focus:border-[#265347] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor={`meaning-${item.id}`}
                  className="mb-1.5 block text-sm font-semibold text-[#2C3531]"
                >
                  Korean meaning
                </label>
                <input
                  id={`meaning-${item.id}`}
                  type="text"
                  value={item.koreanMeaning}
                  onChange={(e) =>
                    handleFieldChange(item.id, 'koreanMeaning', e.target.value)
                  }
                  placeholder="예: 정신을 차리다"
                  className="min-h-[48px] w-full rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-4 py-3 text-base text-[#1C2421] placeholder:text-[#98A39D] focus:border-[#265347] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor={`movie-${item.id}`}
                  className="mb-1.5 block text-sm font-semibold text-[#2C3531]"
                >
                  Movie
                </label>
                <input
                  id={`movie-${item.id}`}
                  type="text"
                  value={item.movie}
                  onChange={(e) =>
                    handleFieldChange(item.id, 'movie', e.target.value)
                  }
                  placeholder="e.g. inside out 2"
                  className="min-h-[48px] w-full rounded-xl border border-[#D6DCD3] bg-[#FAFAF7] px-4 py-3 text-base text-[#1C2421] placeholder:text-[#98A39D] focus:border-[#265347] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-4">
        <button
          type="button"
          disabled={!isReady}
          onClick={onNext}
          className={`inline-flex min-h-[56px] w-full sm:w-auto items-center justify-center gap-3 rounded-2xl px-8 py-4 text-lg font-semibold transition-colors ${
            isReady
              ? 'bg-[#265347] text-white hover:bg-[#1E4339] cursor-pointer shadow-sm'
              : 'bg-[#D6DCD3] text-[#7D8782] cursor-not-allowed'
          }`}
        >
          <span>Next: Choose Scene & Style</span>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
