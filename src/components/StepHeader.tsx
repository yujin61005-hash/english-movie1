import { RotateCcw } from 'lucide-react';

export type AppStep = 1 | 2 | 3 | 4 | 5 | 6;

interface StepHeaderProps {
  currentStep: AppStep;
  maxReachedStep: AppStep;
  onSelectStep: (step: AppStep) => void;
  onResetSample: () => void;
}

const STEPS: Array<{ id: AppStep; label: string }> = [
  { id: 1, label: '1. Inputs' },
  { id: 2, label: '2. Scene' },
  { id: 3, label: '3. Storyboard' },
  { id: 4, label: '4. Video' },
  { id: 5, label: '5. Final' },
  { id: 6, label: '6. Quiz' },
];

export function StepHeader({
  currentStep,
  maxReachedStep,
  onSelectStep,
  onResetSample,
}: StepHeaderProps) {
  return (
    <header className="border-b border-[#E2E5DD] bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:gap-8 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectStep(1)}
          className="font-display text-xl font-bold tracking-tight text-[#1C2421] whitespace-nowrap shrink-0 hover:text-[#265347] transition-colors cursor-pointer"
        >
          TheExamPanic
        </button>

        <nav
          aria-label="Workflow steps"
          className="hidden md:flex items-center gap-6 text-[15px] font-medium"
        >
          {STEPS.map((step) => {
            const isActive = currentStep === step.id;
            const isReachable = step.id <= maxReachedStep;
            return (
              <button
                key={step.id}
                type="button"
                disabled={!isReachable}
                onClick={() => isReachable && onSelectStep(step.id)}
                className={`whitespace-nowrap shrink-0 py-1.5 transition-colors border-b-2 ${
                  isActive
                    ? 'border-[#265347] text-[#1C2421] font-semibold'
                    : isReachable
                      ? 'border-transparent text-[#5A6560] hover:text-[#1C2421] cursor-pointer'
                      : 'border-transparent text-[#A8B0AB] cursor-not-allowed'
                }`}
              >
                {step.label}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onResetSample}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE0D6] bg-[#F8F8F5] px-4 py-2 text-sm font-semibold text-[#303B36] hover:bg-[#EEF1EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset Sample</span>
        </button>
      </div>

      {/* Compact mobile step bar (non-sticky so full viewport remains free) */}
      <div className="flex md:hidden items-center justify-between gap-1 border-t border-[#ECEEE8] bg-[#FAFAF7] px-3 py-2 overflow-x-auto">
        {STEPS.map((step) => {
          const isActive = currentStep === step.id;
          const isReachable = step.id <= maxReachedStep;
          return (
            <button
              key={step.id}
              type="button"
              disabled={!isReachable}
              onClick={() => isReachable && onSelectStep(step.id)}
              className={`min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[#265347] text-white'
                  : isReachable
                    ? 'text-[#44504A] hover:bg-[#ECEEE8]'
                    : 'text-[#A8B0AB]'
              }`}
            >
              {step.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
