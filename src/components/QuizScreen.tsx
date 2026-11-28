import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { ExpressionItem } from '../types';

type QuestionType = 'ko-to-en' | 'en-to-ko';

interface QuizQuestion {
  id: string;
  type: QuestionType;
  promptText: string;
  correctAnswer: string;
  options: string[];
  movie: string;
  expression: string;
  koreanMeaning: string;
}

interface AnswerRecord {
  question: QuizQuestion;
  selectedOption: string;
  isCorrect: boolean;
}

interface QuizScreenProps {
  expressions: ExpressionItem[];
  onBack: () => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateQuizQuestions(expressions: ExpressionItem[]): QuizQuestion[] {
  const validItems = expressions.filter(
    (item) =>
      item.expression.trim().length > 0 && item.koreanMeaning.trim().length > 0,
  );

  if (validItems.length === 0) return [];

  const targetPool = shuffleArray(validItems).slice(0, 5);
  const baseTypes: QuestionType[] = [
    'ko-to-en',
    'ko-to-en',
    'en-to-ko',
    'en-to-ko',
    Math.random() < 0.5 ? 'ko-to-en' : 'en-to-ko',
  ];
  const mixedTypes = shuffleArray(baseTypes);

  return targetPool.map((target, idx) => {
    const qType = mixedTypes[idx % mixedTypes.length];
    const targetExpr = target.expression.trim();
    const targetMeaning = target.koreanMeaning.trim();

    if (qType === 'ko-to-en') {
      const distractorPool = Array.from(
        new Set(
          validItems
            .filter((item) => item.id !== target.id)
            .map((item) => item.expression.trim())
            .filter((text) => text.length > 0 && text !== targetExpr),
        ),
      );
      const distractors = shuffleArray(distractorPool).slice(0, 3);
      const options = shuffleArray([targetExpr, ...distractors]);

      return {
        id: `${target.id}-ko-en-${idx}`,
        type: 'ko-to-en',
        promptText: targetMeaning,
        correctAnswer: targetExpr,
        options,
        movie: target.movie.trim(),
        expression: targetExpr,
        koreanMeaning: targetMeaning,
      };
    }

    const distractorPool = Array.from(
      new Set(
        validItems
          .filter((item) => item.id !== target.id)
          .map((item) => item.koreanMeaning.trim())
          .filter((text) => text.length > 0 && text !== targetMeaning),
      ),
    );
    const distractors = shuffleArray(distractorPool).slice(0, 3);
    const options = shuffleArray([targetMeaning, ...distractors]);

    return {
      id: `${target.id}-en-ko-${idx}`,
      type: 'en-to-ko',
      promptText: targetExpr,
      correctAnswer: targetMeaning,
      options,
      movie: target.movie.trim(),
      expression: targetExpr,
      koreanMeaning: targetMeaning,
    };
  });
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizScreen({ expressions, onBack }: QuizScreenProps) {
  const [questions, setQuestions] = useState<QuizQuestion[]>(() =>
    generateQuizQuestions(expressions),
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [isFinished, setIsFinished] = useState(false);

  useEffect(() => {
    setQuestions(generateQuizQuestions(expressions));
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswers([]);
    setIsFinished(false);
  }, [expressions]);

  const handleTryAgain = () => {
    setQuestions(generateQuizQuestions(expressions));
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswers([]);
    setIsFinished(false);
  };

  const totalQuestions = questions.length;
  const currentQuestion = questions[currentIndex];
  const score = answers.filter((a) => a.isCorrect).length;

  const handleSelectOption = (option: string) => {
    if (!currentQuestion || selectedOption !== null) return;
    setSelectedOption(option);
    const isCorrect = option === currentQuestion.correctAnswer;
    setAnswers((prev) => [
      ...prev,
      {
        question: currentQuestion,
        selectedOption: option,
        isCorrect,
      },
    ]);
  };

  const handleNextQuestion = () => {
    if (currentIndex + 1 < totalQuestions) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      setIsFinished(true);
    }
  };

  if (totalQuestions === 0) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="rounded-2xl border border-[#E2E5DD] bg-white p-6 sm:p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-[#1C2421]">
            6. Quiz – Review the Expressions
          </h1>
          <p className="mt-3 text-base text-[#4F5D57]">
            Please enter at least 5 English expressions and Korean meanings in
            Step 1 (Inputs) to start your review quiz.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#D4DBD1] bg-[#FAFAF7] px-6 py-3 text-base font-semibold text-[#303B36] hover:bg-[#EEF1EA] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>Back to Final Film</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#4F5D57]">
          Step 6 of 6 · Review the Expressions
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#1C2421] sm:text-4xl text-balance">
          Test the movie expressions you learned
        </h1>
        <p className="mt-2 text-base sm:text-lg text-[#4F5D57] max-w-2xl">
          Match each English expression and Korean meaning from your film.
        </p>
      </div>

      {!isFinished && currentQuestion ? (
        <div className="space-y-6">
          {/* Progress & Score Bar */}
          <div className="rounded-2xl border border-[#E2E5DD] bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4 text-sm sm:text-base font-semibold text-[#303B36]">
              <span className="tabular-nums">
                Question {currentIndex + 1} of {totalQuestions}
              </span>
              <span className="font-mono text-[#265347] tabular-nums">
                Score: {score} / {totalQuestions}
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#ECEEE8]">
              <div
                className="h-full bg-[#265347] transition-all duration-300"
                style={{
                  width: `${((currentIndex + (selectedOption ? 1 : 0)) / totalQuestions) * 100}%`,
                }}
              />
            </div>
          </div>

          {/* Question Card */}
          <div className="rounded-2xl border border-[#E2E5DD] bg-white p-5 sm:p-8 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[#4F5D57]">
              <span>
                {currentQuestion.type === 'ko-to-en'
                  ? 'Korean → English'
                  : 'English → Korean'}
              </span>
              {currentQuestion.movie && (
                <span>Movie: {currentQuestion.movie}</span>
              )}
            </div>

            <p className="mt-4 text-sm font-medium text-[#5A6560]">
              {currentQuestion.type === 'ko-to-en'
                ? 'Choose the matching English expression:'
                : 'Choose the matching Korean meaning:'}
            </p>

            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C2421] leading-snug">
              {currentQuestion.promptText}
            </h2>

            {/* 4 Multiple-Choice Options */}
            <div className="mt-6 space-y-3">
              {currentQuestion.options.map((option, idx) => {
                const isAnswered = selectedOption !== null;
                const isSelected = selectedOption === option;
                const isCorrectOption = option === currentQuestion.correctAnswer;

                let optionClasses =
                  'border-[#DCE0D6] bg-[#FAFAF7] text-[#1C2421] hover:border-[#265347] hover:bg-[#F2F5F0] cursor-pointer';
                let badgeClasses = 'border-[#D4DBD1] bg-white text-[#4F5D57]';

                if (isAnswered) {
                  if (isCorrectOption) {
                    optionClasses =
                      'border-[#265347] bg-[#EEF4F0] text-[#1C2421] cursor-default';
                    badgeClasses =
                      'border-[#265347] bg-[#265347] text-white';
                  } else if (isSelected && !isCorrectOption) {
                    optionClasses =
                      'border-[#D97777] bg-[#FDF2F2] text-[#9B1C1C] cursor-default';
                    badgeClasses =
                      'border-[#D97777] bg-[#D97777] text-white';
                  } else {
                    optionClasses =
                      'border-[#E6E9E2] bg-[#FAFAF7] text-[#7A847F] opacity-75 cursor-default';
                  }
                }

                return (
                  <button
                    key={`${currentQuestion.id}-opt-${idx}`}
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleSelectOption(option)}
                    className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-base sm:text-lg font-medium transition-colors ${optionClasses}`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-bold ${badgeClasses}`}
                      >
                        {OPTION_LETTERS[idx] ?? idx + 1}
                      </span>
                      <span>{option}</span>
                    </div>

                    {isAnswered && isCorrectOption && (
                      <CheckCircle2
                        className="h-5 w-5 shrink-0 text-[#265347]"
                        aria-hidden="true"
                      />
                    )}
                    {isAnswered && isSelected && !isCorrectOption && (
                      <XCircle
                        className="h-5 w-5 shrink-0 text-[#B42318]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Immediate Feedback */}
            {selectedOption !== null && (
              <div
                role="status"
                className={`mt-6 rounded-xl border p-4 sm:p-5 ${
                  selectedOption === currentQuestion.correctAnswer
                    ? 'border-[#B8D4C5] bg-[#EEF4F0] text-[#1E4339]'
                    : 'border-[#F3C5C5] bg-[#FDF2F2] text-[#9B1C1C]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {selectedOption === currentQuestion.correctAnswer ? (
                    <CheckCircle2
                      className="mt-0.5 h-6 w-6 shrink-0 text-[#265347]"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 h-6 w-6 shrink-0 text-[#B42318]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1 text-base">
                    <p className="font-bold">
                      {selectedOption === currentQuestion.correctAnswer
                        ? 'Correct! Nice job.'
                        : 'Incorrect.'}
                    </p>
                    {selectedOption !== currentQuestion.correctAnswer && (
                      <p>
                        Correct answer:{' '}
                        <span className="font-semibold">
                          {currentQuestion.correctAnswer}
                        </span>
                      </p>
                    )}
                    <p className="text-sm opacity-90">
                      {currentQuestion.expression} —{' '}
                      {currentQuestion.koreanMeaning}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Next Question CTA */}
            {selectedOption !== null && (
              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="inline-flex min-h-[54px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-2xl bg-[#265347] px-7 py-3.5 text-lg font-semibold text-white hover:bg-[#1E4339] transition-colors shadow-sm cursor-pointer"
                >
                  <span>
                    {currentIndex + 1 < totalQuestions
                      ? 'Next Question'
                      : 'See Final Score'}
                  </span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Quiz Summary Card */
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E2E5DD] bg-white p-6 sm:p-8 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF4F0] text-[#265347]">
              <Award className="h-8 w-8" aria-hidden="true" />
            </div>

            <p className="mt-4 text-sm font-semibold text-[#4F5D57]">
              Quiz Complete
            </p>
            <h2 className="mt-1 font-display text-4xl font-bold text-[#1C2421] tabular-nums">
              {score} / {totalQuestions}
            </h2>
            <p className="mt-2 text-base sm:text-lg text-[#4F5D57]">
              {score === totalQuestions
                ? 'Perfect score! You mastered every expression from your film.'
                : score >= 3
                  ? 'Great work! Review any missed expressions below and try again.'
                  : 'Good start! Review the answers below and give it another try.'}
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleTryAgain}
                className="inline-flex min-h-[54px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-2xl bg-[#265347] px-8 py-3.5 text-lg font-semibold text-white hover:bg-[#1E4339] transition-colors shadow-sm cursor-pointer"
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                <span>Try Again</span>
              </button>
            </div>
          </div>

          {/* Per-question Review List */}
          <div className="rounded-2xl border border-[#E2E5DD] bg-white p-5 sm:p-6">
            <h3 className="font-display text-lg font-bold text-[#1C2421] mb-4">
              Your Answers
            </h3>
            <ul className="divide-y divide-[#ECEEE8]">
              {answers.map((record, idx) => (
                <li
                  key={record.question.id}
                  className="py-3.5 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-base font-semibold text-[#1C2421]">
                      {idx + 1}. {record.question.expression}
                    </p>
                    <p className="text-sm text-[#52605A]">
                      {record.question.koreanMeaning}
                    </p>
                    {!record.isCorrect && (
                      <p className="text-sm text-[#9B1C1C]">
                        Your choice: {record.selectedOption}
                      </p>
                    )}
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 text-sm font-semibold ${
                      record.isCorrect ? 'text-[#265347]' : 'text-[#9B1C1C]'
                    }`}
                  >
                    {record.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Missed</span>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[#D4DBD1] bg-white px-6 py-3.5 text-base font-semibold text-[#303B36] hover:bg-[#F2F5F0] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back to Final Film</span>
        </button>
      </div>
    </section>
  );
}
