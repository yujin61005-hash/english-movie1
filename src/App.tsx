import { useCallback, useState } from 'react';
import { InputScreen } from './components/InputScreen';
import { SceneScreen } from './components/SceneScreen';
import { StepHeader, type AppStep } from './components/StepHeader';
import { StoryboardScreen } from './components/StoryboardScreen';
import { VideoScreen } from './components/VideoScreen';
import { FinalScreen } from './components/FinalScreen';
import { QuizScreen } from './components/QuizScreen';
import {
  DEFAULT_EXPRESSIONS,
  DEFAULT_SCENE,
  DEFAULT_STORYBOARD,
} from './data/presets';
import type {
  BeatAudioData,
  ExpressionItem,
  SceneConfig,
  StoryboardBeat,
} from './types';

async function fetchJsonSafe<T>(
  url: string,
  init: RequestInit,
  fallbackError: string,
): Promise<T> {
  const attemptFetch = async () => {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.headers ?? {}),
      },
    });
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    const looksLikeHtml =
      text.trimStart().startsWith('<') || contentType.includes('text/html');

    return { res, text, looksLikeHtml };
  };

  let { res, text, looksLikeHtml } = await attemptFetch();

  // Retry once on transient HTML/proxy response (e.g. dev server restart)
  if (looksLikeHtml) {
    await new Promise((r) => setTimeout(r, 500));
    ({ res, text, looksLikeHtml } = await attemptFetch());
  }

  if (looksLikeHtml) {
    throw new Error(
      'Server API returned a web page instead of data. Please refresh the page and try again.',
    );
  }

  let data: T & { error?: string };
  try {
    data = JSON.parse(text) as T & { error?: string };
  } catch {
    throw new Error(fallbackError);
  }

  if (!res.ok) {
    throw new Error(data.error || fallbackError);
  }

  return data;
}

export default function App() {
  const [currentStep, setCurrentStep] = useState<AppStep>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<AppStep>(1);

  const [expressions, setExpressions] = useState<ExpressionItem[]>(() =>
    DEFAULT_EXPRESSIONS.map((e) => ({ ...e })),
  );
  const [scene, setScene] = useState<SceneConfig>(() => ({ ...DEFAULT_SCENE }));
  const [beats, setBeats] = useState<StoryboardBeat[]>(() =>
    DEFAULT_STORYBOARD.map((b) => ({
      ...b,
      lines: b.lines.map((l) => ({ ...l })),
      usedExpressions: [...b.usedExpressions],
    })),
  );

  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);
  const [storyboardError, setStoryboardError] = useState<string | null>(null);
  const [regeneratingBeatId, setRegeneratingBeatId] = useState<
    StoryboardBeat['id'] | null
  >(null);

  const [audioMap, setAudioMap] = useState<Record<string, BeatAudioData>>({});
  const [voiceMode, setVoiceMode] = useState<'gemini' | 'browser'>('gemini');
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioProgressLabel, setAudioProgressLabel] = useState('');
  const [audioError, setAudioError] = useState<string | null>(null);

  const goToStep = (step: AppStep) => {
    setCurrentStep(step);
    const unlocked: AppStep = step === 5 ? 6 : step;
    setMaxReachedStep((prev) => (unlocked > prev ? unlocked : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetSample = () => {
    setExpressions(DEFAULT_EXPRESSIONS.map((e) => ({ ...e })));
    setScene({ ...DEFAULT_SCENE });
    setBeats(
      DEFAULT_STORYBOARD.map((b) => ({
        ...b,
        lines: b.lines.map((l) => ({ ...l })),
        usedExpressions: [...b.usedExpressions],
      })),
    );
    setAudioMap({});
    setStoryboardError(null);
    setAudioError(null);
    setCurrentStep(1);
    setMaxReachedStep(1);
  };

  const handleGenerateFreshStoryboard = async () => {
    setIsGeneratingStoryboard(true);
    setStoryboardError(null);
    try {
      const filled = expressions.filter((e) => e.expression.trim().length > 0);
      const data = await fetchJsonSafe<{ beats?: StoryboardBeat[] }>(
        '/api/storyboard/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expressions: filled, scene }),
        },
        'Could not generate storyboard.',
      );
      if (Array.isArray(data.beats) && data.beats.length === 4) {
        setBeats(data.beats);
        setAudioMap({});
        goToStep(3);
      } else {
        throw new Error('Received incomplete storyboard beats.');
      }
    } catch (err) {
      setStoryboardError(
        err instanceof Error ? err.message : 'Failed to generate storyboard.',
      );
    } finally {
      setIsGeneratingStoryboard(false);
    }
  };

  const handleRegenerateBeat = async (beat: StoryboardBeat) => {
    setRegeneratingBeatId(beat.id);
    setStoryboardError(null);
    try {
      const filled = expressions.filter((e) => e.expression.trim().length > 0);
      const data = await fetchJsonSafe<{ beat?: StoryboardBeat }>(
        '/api/storyboard/regenerate-beat',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            beat,
            allBeats: beats,
            expressions: filled,
            scene,
          }),
        },
        'Failed to regenerate beat.',
      );
      if (data.beat) {
        const updatedBeat = data.beat;
        setBeats((prev) =>
          prev.map((b) => (b.id === beat.id ? updatedBeat : b)),
        );
        // Clear cached audio for the edited/regenerated beat
        setAudioMap((prev) => {
          const next = { ...prev };
          delete next[beat.id];
          return next;
        });
      }
    } catch (err) {
      setStoryboardError(
        err instanceof Error ? err.message : 'Failed to regenerate beat.',
      );
    } finally {
      setRegeneratingBeatId(null);
    }
  };

  const handleUpdateBeat = (updated: StoryboardBeat) => {
    setBeats((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setAudioMap((prev) => {
      const next = { ...prev };
      delete next[updated.id];
      return next;
    });
  };

  const generateAllMissingVoices = useCallback(
    async (forceRegenerate = false) => {
      setIsGeneratingAudio(true);
      setAudioError(null);

      try {
        const nextMap: Record<string, BeatAudioData> = forceRegenerate
          ? {}
          : { ...audioMap };

        for (let i = 0; i < beats.length; i++) {
          const beat = beats[i];
          if (!forceRegenerate && nextMap[beat.id]) {
            continue;
          }
          setAudioProgressLabel(`Voice ${i + 1} / ${beats.length}...`);

          const data = await fetchJsonSafe<{
            wavBase64: string;
            durationSec: number;
            lineTimings?: Array<{ startSec: number; endSec: number }>;
          }>(
            '/api/tts/beat',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                beatId: beat.id,
                lines: beat.lines,
              }),
            },
            `Could not generate voice for ${beat.label}.`,
          );

          nextMap[beat.id] = {
            beatId: beat.id,
            wavBase64: data.wavBase64,
            durationSec: data.durationSec,
            lineTimings: data.lineTimings,
          };
          setAudioMap({ ...nextMap });
        }
      } catch (err) {
        setAudioError(
          err instanceof Error
            ? err.message
            : 'Failed to generate English voiceover.',
        );
      } finally {
        setIsGeneratingAudio(false);
        setAudioProgressLabel('');
      }
    },
    [audioMap, beats],
  );

  const handleEnterVideoScreen = async () => {
    goToStep(4);
    const hasAll = beats.every((b) => Boolean(audioMap[b.id]));
    if (!hasAll) {
      await generateAllMissingVoices(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F2] text-[#1C2421]">
      <StepHeader
        currentStep={currentStep}
        maxReachedStep={maxReachedStep}
        onSelectStep={(s) => setCurrentStep(s)}
        onResetSample={handleResetSample}
      />

      <main className="flex-1 pb-12">
        {currentStep === 1 && (
          <InputScreen
            expressions={expressions}
            onChangeExpressions={setExpressions}
            onNext={() => goToStep(2)}
          />
        )}

        {currentStep === 2 && (
          <SceneScreen
            scene={scene}
            isGenerating={isGeneratingStoryboard}
            errorMessage={storyboardError}
            onChangeScene={setScene}
            onBack={() => goToStep(1)}
            onUsePresetStoryboard={() => {
              setStoryboardError(null);
              goToStep(3);
            }}
            onGenerateWithAI={handleGenerateFreshStoryboard}
          />
        )}

        {currentStep === 3 && (
          <StoryboardScreen
            beats={beats}
            expressions={expressions}
            style={scene.style}
            regeneratingBeatId={regeneratingBeatId}
            errorMessage={storyboardError}
            onUpdateBeat={handleUpdateBeat}
            onRegenerateBeat={handleRegenerateBeat}
            onBack={() => goToStep(2)}
            onNext={handleEnterVideoScreen}
          />
        )}

        {currentStep === 4 && (
          <VideoScreen
            beats={beats}
            style={scene.style}
            audioMap={audioMap}
            voiceMode={voiceMode}
            isGeneratingAudio={isGeneratingAudio}
            audioProgressLabel={audioProgressLabel}
            audioError={audioError}
            onGenerateVoices={() => generateAllMissingVoices(false)}
            onSwitchVoiceMode={(mode) => {
              setVoiceMode(mode);
              if (mode === 'browser') {
                setAudioError(null);
              }
            }}
            onBack={() => goToStep(3)}
            onNext={() => goToStep(5)}
          />
        )}

        {currentStep === 5 && (
          <FinalScreen
            beats={beats}
            expressions={expressions}
            style={scene.style}
            audioMap={audioMap}
            voiceMode={voiceMode}
            onBack={() => goToStep(4)}
            onStartOver={handleResetSample}
            onNextQuiz={() => goToStep(6)}
          />
        )}

        {currentStep === 6 && (
          <QuizScreen
            expressions={expressions}
            onBack={() => goToStep(5)}
          />
        )}
      </main>

      <footer className="border-t border-[#E2E5DD] bg-white py-5 text-center text-sm text-[#5A6560]">
        Made with Google AI Studio · Script by [Yun Hwa Choi]
      </footer>
    </div>
  );
}
