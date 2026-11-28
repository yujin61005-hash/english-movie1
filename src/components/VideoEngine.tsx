import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import { BEAT_ARTWORK, FILM_CREDIT } from '../data/presets';
import type { BeatAudioData, StoryboardBeat, VisualStyle } from '../types';
import {
  generateCheerfulSoundtrackBuffer,
  generatePanicSoundtrackBuffer,
} from '../utils/soundtrack';
import { buildWordSyncedSubtitles } from '../utils/storyboardUtils';

interface VideoEngineProps {
  beats: StoryboardBeat[];
  style: VisualStyle;
  audioMap: Record<string, BeatAudioData>;
  voiceMode?: 'gemini' | 'browser';
  showBeatSelectors?: boolean;
  showDownloadButton?: boolean;
  onDownloadComplete?: () => void;
}

const CANVAS_W = 1280;
const CANVAS_H = 720;

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

interface SubtitlePage {
  lines: string[];
  charEnd: number;
}

function wrapSubtitlePages(text: string, maxCharsPerLine = 42): SubtitlePage[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const wrappedLines: Array<{ text: string; charEnd: number }> = [];
  let current = '';
  let charPos = 0;

  for (const w of words) {
    const idx = text.indexOf(w, charPos);
    const wordEnd = (idx >= 0 ? idx : charPos) + w.length;
    const candidate = current ? `${current} ${w}` : w;
    if (current && candidate.length > maxCharsPerLine) {
      wrappedLines.push({ text: current, charEnd: charPos });
      current = w;
    } else {
      current = candidate;
    }
    charPos = wordEnd;
  }
  if (current) {
    wrappedLines.push({ text: current, charEnd: text.length });
  }

  const pages: SubtitlePage[] = [];
  for (let i = 0; i < wrappedLines.length; i += 2) {
    const slice = wrappedLines.slice(i, i + 2);
    pages.push({
      lines: slice.map((s) => s.text),
      charEnd: slice[slice.length - 1].charEnd,
    });
  }
  return pages;
}

function detectWaveformBounds(buffer: AudioBuffer): {
  speechStartSec: number;
  speechEndSec: number;
} {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const step = Math.max(1, Math.floor(sampleRate * 0.02)); // 20ms windows
  const threshold = 0.012;

  let firstIdx = -1;
  let lastIdx = -1;

  for (let i = 0; i < data.length; i += step) {
    let peak = 0;
    const end = Math.min(data.length, i + step);
    for (let j = i; j < end; j++) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    if (peak >= threshold) {
      if (firstIdx === -1) firstIdx = i;
      lastIdx = end;
    }
  }

  if (firstIdx === -1 || lastIdx === -1) {
    return { speechStartSec: 0, speechEndSec: buffer.duration };
  }
  return {
    speechStartSec: Math.max(0, firstIdx / sampleRate),
    speechEndSec: Math.min(buffer.duration, lastIdx / sampleRate),
  };
}

export function VideoEngine({
  beats,
  style,
  audioMap,
  voiceMode = 'gemini',
  showBeatSelectors = false,
  showDownloadButton = false,
  onDownloadComplete,
}: VideoEngineProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  const audioCtxRef = useRef<AudioContext | null>(null);
  const decodedBuffersRef = useRef<Record<string, AudioBuffer>>({});
  const waveformBoundsRef = useRef<
    Record<string, { speechStartSec: number; speechEndSec: number }>
  >({});
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const speechTimersRef = useRef<number[]>([]);
  const playbackSessionRef = useRef<number>(0);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const liveBrowserSubtitleRef = useRef<{
    beatId: string;
    lines: string[];
  } | null>(null);
  const isBrowserSpeakingRef = useRef<boolean>(false);
  const startedBrowserBeatRef = useRef<string | null>(null);
  const activeBeatIndexRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const isExportingRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const playStartTimestampRef = useRef<number>(0);
  const playRangeRef = useRef<{ startSec: number; endSec: number }>({
    startSec: 0,
    endSec: 30,
  });
  const fullAbortResolversRef = useRef<Array<() => void>>([]);
  const bgMusicBuffersRef = useRef<{
    panic: AudioBuffer;
    cheerful: AudioBuffer;
  } | null>(null);
  const bgPanicSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bgPanicGainRef = useRef<GainNode | null>(null);
  const bgCheerfulSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bgCheerfulGainRef = useRef<GainNode | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgressSec, setExportProgressSec] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [imagesLoaded, setImagesLoaded] = useState(false);

  const totalDurationSec = beats[beats.length - 1]?.endSec ?? 30;

  // Preload all 4 beat images for the current style
  useEffect(() => {
    let cancelled = false;
    setImagesLoaded(false);
    const entries = beats.map((b) => [b.id, BEAT_ARTWORK[style][b.id]] as const);
    let loadedCount = 0;

    entries.forEach(([beatId, src]) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        imagesRef.current[beatId] = img;
        loadedCount++;
        if (loadedCount === entries.length) {
          setImagesLoaded(true);
        }
      };
      img.onerror = () => {
        if (cancelled) return;
        loadedCount++;
        if (loadedCount === entries.length) {
          setImagesLoaded(true);
        }
      };
      img.src = src;
    });

    return () => {
      cancelled = true;
    };
  }, [beats, style]);

  // Decode WAV buffers whenever audioMap changes
  useEffect(() => {
    let cancelled = false;

    async function decodeAll() {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;

      for (const beat of beats) {
        const audioData = audioMap[beat.id];
        if (!audioData?.wavBase64) continue;
        try {
          const bufCopy = base64ToArrayBuffer(audioData.wavBase64);
          const decoded = await ctx.decodeAudioData(bufCopy);
          if (!cancelled) {
            decodedBuffersRef.current[beat.id] = decoded;
            waveformBoundsRef.current[beat.id] = detectWaveformBounds(decoded);
          }
        } catch {
          // Ignore individual decode issue
        }
      }
    }

    decodeAll();
    return () => {
      cancelled = true;
    };
  }, [beats, audioMap]);

  const stopAudioNodes = useCallback(() => {
    activeSourcesRef.current.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Already stopped
      }
    });
    activeSourcesRef.current = [];
  }, []);

  const stopBgMusic = useCallback(() => {
    [bgPanicSourceRef, bgCheerfulSourceRef].forEach((ref) => {
      if (ref.current) {
        try {
          ref.current.stop();
          ref.current.disconnect();
        } catch {
          // Already stopped
        }
        ref.current = null;
      }
    });
    [bgPanicGainRef, bgCheerfulGainRef].forEach((ref) => {
      if (ref.current) {
        try {
          ref.current.disconnect();
        } catch {
          // Ignore
        }
        ref.current = null;
      }
    });
  }, []);

  const ensureBgMusicBuffers = useCallback(async (sampleRate = 44100) => {
    if (bgMusicBuffersRef.current) {
      return bgMusicBuffersRef.current;
    }
    const [panic, cheerful] = await Promise.all([
      generatePanicSoundtrackBuffer(sampleRate),
      generateCheerfulSoundtrackBuffer(sampleRate),
    ]);
    bgMusicBuffersRef.current = { panic, cheerful };
    return bgMusicBuffersRef.current;
  }, []);

  // Pre-render both urgent panic (Scenes 1-3) and cheerful twist (Scene 4) tracks once
  useEffect(() => {
    void ensureBgMusicBuffers(44100);
  }, [ensureBgMusicBuffers]);

  const drawBeatArtwork = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      beat: StoryboardBeat,
      localTime: number,
      alpha = 1,
    ) => {
      const beatDuration = Math.max(1, beat.endSec - beat.startSec);
      const progress = Math.max(0, Math.min(1, localTime / beatDuration));
      const img = imagesRef.current[beat.id];

      ctx.save();
      ctx.globalAlpha = alpha;

      if (img && img.complete && img.naturalWidth > 0) {
        let scale = 1.03;
        let offsetX = 0;
        let offsetY = 0;

        if (beat.id === 'hook') {
          scale = 1.0 + progress * 0.07;
          const shakeIntensity =
            localTime < 2.0 ? Math.sin(localTime * 36) * 4 : 0;
          offsetX = shakeIntensity;
        } else if (beat.id === 'problem') {
          scale = 1.06 + Math.sin(progress * Math.PI) * 0.03;
          offsetX = Math.sin(localTime * 6.5) * 8;
          offsetY = Math.cos(localTime * 8.0) * 5;
        } else if (beat.id === 'turn') {
          scale = 1.0 + progress * 0.06;
          offsetX = (progress - 0.5) * -14;
        } else {
          scale = 1.07 - progress * 0.06;
          offsetY = Math.sin(progress * Math.PI) * -6;
        }

        const drawW = CANVAS_W * scale;
        const drawH = CANVAS_H * scale;
        const dx = (CANVAS_W - drawW) / 2 + offsetX;
        const dy = (CANVAS_H - drawH) / 2 + offsetY;

        ctx.drawImage(img, dx, dy, drawW, drawH);

        if (beat.id === 'hook' && localTime < 3.2) {
          const pulse = (localTime * 3) % 1;
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * (1 - pulse)})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(240, 490, 26 + pulse * 36, -Math.PI * 0.75, -Math.PI * 0.25);
          ctx.stroke();
        } else if (beat.id === 'turn' || beat.id === 'close') {
          const sunGrad = ctx.createRadialGradient(
            CANVAS_W * 0.82,
            CANVAS_H * 0.15,
            20,
            CANVAS_W * 0.82,
            CANVAS_H * 0.15,
            460,
          );
          sunGrad.addColorStop(0, 'rgba(255, 248, 220, 0.18)');
          sunGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');
          ctx.fillStyle = sunGrad;
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        }
      } else {
        ctx.fillStyle = '#24302B';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      ctx.restore();
    },
    [],
  );

  const drawSubtitleOverlay = useCallback(
    (ctx: CanvasRenderingContext2D, linesToDraw: string[]) => {
      // Bottom contrast scrim for burned-in subtitles
      const scrim = ctx.createLinearGradient(0, CANVAS_H - 220, 0, CANVAS_H);
      scrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      scrim.addColorStop(0.45, 'rgba(0, 0, 0, 0.48)');
      scrim.addColorStop(1, 'rgba(0, 0, 0, 0.82)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, CANVAS_H - 220, CANVAS_W, 220);

      if (linesToDraw.length > 0) {
        ctx.save();
        ctx.font = '700 34px "Plus Jakarta Sans", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round';

        const lineHeight = 46;
        const baseY =
          linesToDraw.length === 2 ? CANVAS_H - 92 : CANVAS_H - 54;

        linesToDraw.forEach((lineText, idx) => {
          const y = baseY + idx * lineHeight;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 3;
          ctx.strokeStyle = 'rgba(12, 16, 14, 0.9)';
          ctx.lineWidth = 7;
          ctx.strokeText(lineText, CANVAS_W / 2, y);

          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(lineText, CANVAS_W / 2, y);
        });
        ctx.restore();
      }
    },
    [],
  );

  const drawFullSceneFrame = useCallback(
    (params: {
      beat: StoryboardBeat;
      prevBeat: StoryboardBeat | null;
      transitionAlpha: number;
      localTime: number;
      subtitleLines: string[];
    }) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { beat, prevBeat, transitionAlpha, localTime, subtitleLines } =
        params;

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      if (prevBeat && transitionAlpha < 1) {
        const prevDur = Math.max(1, prevBeat.endSec - prevBeat.startSec);
        drawBeatArtwork(ctx, prevBeat, prevDur, 1);
        drawBeatArtwork(ctx, beat, localTime, transitionAlpha);
      } else {
        drawBeatArtwork(ctx, beat, localTime, 1);
      }

      drawSubtitleOverlay(ctx, subtitleLines);
    },
    [drawBeatArtwork, drawSubtitleOverlay],
  );

  const drawFrame = useCallback(
    (timeSec: number, includeEndCard = false) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // Closing credit end card (used after 30s during export)
      if (includeEndCard && timeSec > totalDurationSec) {
        ctx.fillStyle = '#1E2A25';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        ctx.fillStyle = '#F6F6F2';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 44px "Outfit", sans-serif';
        ctx.fillText('TheExamPanic', CANVAS_W / 2, CANVAS_H / 2 - 28);

        ctx.fillStyle = '#B8C9C0';
        ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(FILM_CREDIT, CANVAS_W / 2, CANVAS_H / 2 + 30);
        return;
      }

      const clampedTime = Math.max(0, Math.min(totalDurationSec - 0.001, timeSec));
      const beatIdx = Math.max(
        0,
        beats.findIndex(
          (b) => clampedTime >= b.startSec && clampedTime < b.endSec,
        ),
      );
      const beat = beats[beatIdx] ?? beats[0];
      const beatDuration = Math.max(1, beat.endSec - beat.startSec);
      const localTime = clampedTime - beat.startSec;

      drawBeatArtwork(ctx, beat, localTime, 1);

      // Subtle fade-in / fade-out between beats (0.2s)
      if (localTime < 0.2) {
        ctx.fillStyle = `rgba(24, 30, 27, ${0.35 * (1 - localTime / 0.2)})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // Subtitle selection:
      // 1) If actively playing with live SpeechSynthesis, lock subtitle strictly to utter.onstart/onboundary/onend
      // 2) Otherwise (Gemini WAV playback, export, or paused preview), use exact WAV waveform bounds & lineTimings
      const buffer = voiceMode === 'gemini' ? decodedBuffersRef.current[beat.id] : undefined;
      const playingNow = isPlayingRef.current;
      const exportingNow = isExportingRef.current;
      let linesToDraw: string[] = [];

      if (playingNow && !exportingNow && !buffer) {
        if (
          liveBrowserSubtitleRef.current &&
          liveBrowserSubtitleRef.current.beatId === beat.id
        ) {
          linesToDraw = liveBrowserSubtitleRef.current.lines;
        }
      } else {
        const audioEntry = audioMap[beat.id];
        const audioLeadIn = 0.25;
        const maxWindow = Math.max(1.5, beatDuration - 0.35);
        const playbackRate =
          buffer && buffer.duration > maxWindow
            ? Math.min(1.25, buffer.duration / maxWindow)
            : 1.0;

        const bounds = waveformBoundsRef.current[beat.id];
        const speechStartOffset = bounds ? bounds.speechStartSec / playbackRate : 0;
        const speechSpan = bounds
          ? Math.max(0.6, (bounds.speechEndSec - bounds.speechStartSec) / playbackRate)
          : buffer
            ? buffer.duration / playbackRate
            : (audioEntry?.durationSec ?? Math.min(5.8, maxWindow));

        const adjustedLineTimings = audioEntry?.lineTimings?.map((lt) => ({
          startSec: Math.max(0, lt.startSec - (bounds?.speechStartSec ?? 0)),
          endSec: Math.max(0.2, lt.endSec - (bounds?.speechStartSec ?? 0)),
        }));

        const chunks = buildWordSyncedSubtitles(
          beat,
          audioLeadIn + speechStartOffset,
          speechSpan,
          adjustedLineTimings,
          playbackRate,
        );
        let activeChunk = chunks.find(
          (c) => localTime >= c.startSec && localTime <= c.endSec,
        );
        if (!activeChunk && chunks.length > 0 && !playingNow && !exportingNow && localTime < chunks[0].startSec) {
          activeChunk = chunks[0];
        }
        if (activeChunk) {
          linesToDraw = activeChunk.lines.slice(0, 2);
        }
      }

      drawSubtitleOverlay(ctx, linesToDraw);
    },
    [audioMap, beats, drawBeatArtwork, drawSubtitleOverlay, totalDurationSec, voiceMode],
  );

  // Redraw preview frame whenever paused or images load
  useEffect(() => {
    if (!isPlaying && !isExporting) {
      drawFrame(currentSec);
    }
  }, [currentSec, drawFrame, imagesLoaded, isExporting, isPlaying]);

  const stopSpeechTimers = useCallback(() => {
    playbackSessionRef.current += 1;
    speechTimersRef.current.forEach((id) => window.clearTimeout(id));
    speechTimersRef.current = [];
    activeUtteranceRef.current = null;
    liveBrowserSubtitleRef.current = null;
    isBrowserSpeakingRef.current = false;
    startedBrowserBeatRef.current = null;
    const resolvers = fullAbortResolversRef.current;
    fullAbortResolversRef.current = [];
    resolvers.forEach((fn) => fn());
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    isPlayingRef.current = false;
    stopAudioNodes();
    stopBgMusic();
    stopSpeechTimers();
    setIsPlaying(false);
  }, [stopAudioNodes, stopBgMusic, stopSpeechTimers]);

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, [stopPlayback]);

  const speakBeatSequentially = useCallback(
    async (beat: StoryboardBeat, sessionId: number) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      isBrowserSpeakingRef.current = true;
      liveBrowserSubtitleRef.current = null;

      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, 180);
        speechTimersRef.current.push(id);
      });
      if (playbackSessionRef.current !== sessionId) return;

      const voices = window.speechSynthesis
        .getVoices()
        .filter((v) => v.lang.startsWith('en'));

      for (let i = 0; i < beat.lines.length; i++) {
        if (playbackSessionRef.current !== sessionId) return;
        const line = beat.lines[i];
        const pages = wrapSubtitlePages(line.text, 42);
        if (pages.length === 0) continue;

        await new Promise<void>((resolve) => {
          const utter = new SpeechSynthesisUtterance(line.text);
          activeUtteranceRef.current = utter;
          utter.lang = 'en-US';
          utter.rate = 1.0;
          utter.pitch = line.speaker === 'Friend' ? 1.15 : 0.96;
          if (voices.length > 0) {
            utter.voice =
              line.speaker === 'Friend' && voices.length > 1
                ? voices[1]
                : voices[0];
          }

          let settled = false;
          let fallbackStartId = 0;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(fallbackStartId);
            activeUtteranceRef.current = null;
            resolve();
          };

          // Show the subtitle ONLY when the speaker actually starts speaking
          utter.onstart = () => {
            if (playbackSessionRef.current !== sessionId) return;
            window.clearTimeout(fallbackStartId);
            liveBrowserSubtitleRef.current = {
              beatId: beat.id,
              lines: pages[0].lines,
            };
          };

          // If a sentence spans multiple 2-line pages, flip pages at the exact spoken word
          utter.onboundary = (ev) => {
            if (playbackSessionRef.current !== sessionId) return;
            const charIdx = ev.charIndex ?? 0;
            const page =
              pages.find((p) => charIdx < p.charEnd) ?? pages[pages.length - 1];
            liveBrowserSubtitleRef.current = {
              beatId: beat.id,
              lines: page.lines,
            };
          };

          utter.onend = finish;
          utter.onerror = finish;

          // Safety guard only if browser fails to fire onstart/onend
          fallbackStartId = window.setTimeout(() => {
            if (
              playbackSessionRef.current === sessionId &&
              !liveBrowserSubtitleRef.current
            ) {
              liveBrowserSubtitleRef.current = {
                beatId: beat.id,
                lines: pages[0].lines,
              };
            }
          }, 900);
          speechTimersRef.current.push(fallbackStartId);

          const safetyEndId = window.setTimeout(finish, 14000);
          speechTimersRef.current.push(safetyEndId);

          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utter);
        });

        if (playbackSessionRef.current !== sessionId) return;

        // Clear subtitle ONLY after utter.onend confirms the speaker finished
        liveBrowserSubtitleRef.current = null;

        if (i < beat.lines.length - 1) {
          await new Promise<void>((resolve) => {
            const id = window.setTimeout(resolve, 650);
            speechTimersRef.current.push(id);
          });
        }
      }

      if (playbackSessionRef.current === sessionId) {
        isBrowserSpeakingRef.current = false;
      }
    },
    [],
  );

  const scheduleBeatAudio = useCallback(
    async (
      rangeStartSec: number,
      rangeEndSec: number,
      destinationNode?: AudioNode,
    ) => {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      stopAudioNodes();
      stopSpeechTimers();
      const now = ctx.currentTime;

      for (const beat of beats) {
        if (beat.endSec <= rangeStartSec || beat.startSec >= rangeEndSec) {
          continue;
        }
        const buffer = voiceMode === 'gemini' ? decodedBuffersRef.current[beat.id] : undefined;
        const playAtOffset = Math.max(0, beat.startSec + 0.25 - rangeStartSec);

        if (buffer) {
          const beatSlot = Math.max(1, beat.endSec - beat.startSec);
          const maxWindow = Math.max(1.5, beatSlot - 0.35);
          const playbackRate =
            buffer.duration > maxWindow
              ? Math.min(1.25, buffer.duration / maxWindow)
              : 1.0;

          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = playbackRate;
          source.connect(ctx.destination);
          if (destinationNode) {
            source.connect(destinationNode);
          }
          source.start(now + playAtOffset);
          activeSourcesRef.current.push(source);
        }
      }
    },
    [beats, stopAudioNodes, stopSpeechTimers, voiceMode],
  );

  const playRange = useCallback(
    async (startSec: number, endSec: number) => {
      stopPlayback();
      playRangeRef.current = { startSec, endSec };
      isPlayingRef.current = true;
      setIsPlaying(true);

      await scheduleBeatAudio(startSec, endSec);
      const sessionId = playbackSessionRef.current;

      playStartTimestampRef.current = performance.now();
      let prevFrameMs = performance.now();

      const tick = (nowMs: number) => {
        if (playbackSessionRef.current !== sessionId) return;
        const frameDeltaMs = nowMs - prevFrameMs;
        prevFrameMs = nowMs;

        const elapsed = (nowMs - playStartTimestampRef.current) / 1000;
        let t = startSec + elapsed;

        const currentActiveBeat = beats.find(
          (b) => t >= b.startSec && t < b.endSec,
        ) ?? beats[beats.length - 1];

        if (currentActiveBeat) {
          const hasWav =
            voiceMode === 'gemini' &&
            Boolean(decodedBuffersRef.current[currentActiveBeat.id]);
          if (!hasWav && startedBrowserBeatRef.current !== currentActiveBeat.id) {
            startedBrowserBeatRef.current = currentActiveBeat.id;
            void speakBeatSequentially(currentActiveBeat, sessionId);
          }
        }

        const prevBeatIdx = activeBeatIndexRef.current;
        const prevBeat = beats[prevBeatIdx];
        if (
          prevBeat &&
          isBrowserSpeakingRef.current &&
          t >= Math.min(endSec, prevBeat.endSec) - 0.04
        ) {
          t = Math.min(endSec, prevBeat.endSec) - 0.04;
          playStartTimestampRef.current += frameDeltaMs;
        }

        if (t >= endSec && !isBrowserSpeakingRef.current) {
          stopPlayback();
          setCurrentSec(startSec);
          drawFrame(startSec);
          return;
        }

        setCurrentSec(t);
        const idx = beats.findIndex((b) => t >= b.startSec && t < b.endSec);
        if (idx >= 0) {
          activeBeatIndexRef.current = idx;
          setActiveBeatIndex(idx);
        }

        drawFrame(t);
        rafRef.current = requestAnimationFrame(tick);
      };

      const startIdx = Math.max(
        0,
        beats.findIndex((b) => startSec >= b.startSec && startSec < b.endSec),
      );
      activeBeatIndexRef.current = startIdx;
      setActiveBeatIndex(startIdx);
      rafRef.current = requestAnimationFrame(tick);
    },
    [beats, drawFrame, scheduleBeatAudio, speakBeatSequentially, stopPlayback, voiceMode],
  );

  const speakBeatForFullVideo = useCallback(
    async (beat: StoryboardBeat, sessionId: number, initialDelayMs: number) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }

      isBrowserSpeakingRef.current = true;
      liveBrowserSubtitleRef.current = null;

      await new Promise<void>((resolve) => {
        const done = () => resolve();
        fullAbortResolversRef.current.push(done);
        const id = window.setTimeout(done, initialDelayMs);
        speechTimersRef.current.push(id);
      });
      if (playbackSessionRef.current !== sessionId || !isPlayingRef.current) {
        return;
      }

      const voices = window.speechSynthesis
        .getVoices()
        .filter((v) => v.lang.startsWith('en'));

      for (let i = 0; i < beat.lines.length; i++) {
        if (playbackSessionRef.current !== sessionId || !isPlayingRef.current) {
          return;
        }
        const line = beat.lines[i];
        const pages = wrapSubtitlePages(line.text, 42);
        if (pages.length === 0) continue;

        await new Promise<void>((resolve) => {
          const utter = new SpeechSynthesisUtterance(line.text);
          activeUtteranceRef.current = utter;
          utter.lang = 'en-US';
          utter.rate = 1.0;
          utter.pitch = line.speaker === 'Friend' ? 1.15 : 0.96;
          if (voices.length > 0) {
            utter.voice =
              line.speaker === 'Friend' && voices.length > 1
                ? voices[1]
                : voices[0];
          }

          let settled = false;
          let started = false;
          let audioActuallyStarted = false;
          let currentPageIdx = 0;
          let fallbackStartId = 0;
          let pageAdvanceId = 0;
          let watchdogId = 0;
          let safetyEndId = 0;

          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(fallbackStartId);
            window.clearTimeout(pageAdvanceId);
            window.clearInterval(watchdogId);
            window.clearTimeout(safetyEndId);
            activeUtteranceRef.current = null;
            resolve();
          };

          fullAbortResolversRef.current.push(finish);

          const showFirstPage = () => {
            if (playbackSessionRef.current !== sessionId || settled) return;
            if (!started) {
              started = true;
              liveBrowserSubtitleRef.current = {
                beatId: beat.id,
                lines: pages[0].lines,
              };
              if (pages.length > 1 && pageAdvanceId === 0) {
                const estLineMs = Math.max(1400, line.text.length * 62);
                pageAdvanceId = window.setTimeout(() => {
                  if (
                    playbackSessionRef.current === sessionId &&
                    !settled &&
                    currentPageIdx === 0
                  ) {
                    currentPageIdx = 1;
                    liveBrowserSubtitleRef.current = {
                      beatId: beat.id,
                      lines: pages[1].lines,
                    };
                  }
                }, estLineMs * 0.52);
                speechTimersRef.current.push(pageAdvanceId);
              }
            }
          };

          utter.onstart = () => {
            audioActuallyStarted = true;
            window.clearTimeout(fallbackStartId);
            showFirstPage();
          };

          utter.onboundary = (ev) => {
            if (playbackSessionRef.current !== sessionId || settled) return;
            audioActuallyStarted = true;
            const charIdx = ev.charIndex ?? 0;
            const foundIdx = pages.findIndex((p) => charIdx < p.charEnd);
            const nextIdx = foundIdx >= 0 ? foundIdx : pages.length - 1;
            currentPageIdx = nextIdx;
            started = true;
            liveBrowserSubtitleRef.current = {
              beatId: beat.id,
              lines: pages[nextIdx].lines,
            };
          };

          utter.onend = finish;
          utter.onerror = finish;

          // Guarantee subtitle appears promptly even if OS TTS delays onstart
          fallbackStartId = window.setTimeout(showFirstPage, 250);
          speechTimersRef.current.push(fallbackStartId);

          // Watchdog in case Chrome drops onend after speaking finishes
          const speakStartTime = performance.now();
          watchdogId = window.setInterval(() => {
            if (settled || playbackSessionRef.current !== sessionId) {
              finish();
              return;
            }
            const elapsedMs = performance.now() - speakStartTime;
            const idle =
              !window.speechSynthesis.speaking &&
              !window.speechSynthesis.pending;
            if (
              (audioActuallyStarted && elapsedMs > 300 && idle) ||
              (!audioActuallyStarted && elapsedMs > 2500 && idle)
            ) {
              finish();
            }
          }, 200);

          safetyEndId = window.setTimeout(finish, 14000);
          speechTimersRef.current.push(safetyEndId);

          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          // Do not call speechSynthesis.cancel() right before speak() inside sequential playback
          window.speechSynthesis.speak(utter);
        });

        if (playbackSessionRef.current !== sessionId || !isPlayingRef.current) {
          return;
        }

        // Clear subtitle ONLY after the speaker finishes the entire sentence
        liveBrowserSubtitleRef.current = null;

        if (i < beat.lines.length - 1) {
          await new Promise<void>((resolve) => {
            const done = () => resolve();
            fullAbortResolversRef.current.push(done);
            const id = window.setTimeout(done, 650);
            speechTimersRef.current.push(id);
          });
        }
      }

      if (playbackSessionRef.current === sessionId) {
        isBrowserSpeakingRef.current = false;
      }
    },
    [],
  );

  const playFullVideo = useCallback(async () => {
    stopPlayback();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const sessionId = ++playbackSessionRef.current;
    isPlayingRef.current = true;
    setIsPlaying(true);
    setCurrentSec(0);
    activeBeatIndexRef.current = 0;
    setActiveBeatIndex(0);

    // Pre-fetch both soundtrack buffers and start urgent panic music ONCE for Scenes 1–3
    let bgBuffers: { panic: AudioBuffer; cheerful: AudioBuffer } | null = null;
    try {
      bgBuffers = await ensureBgMusicBuffers(ctx.sampleRate);
      if (playbackSessionRef.current !== sessionId || !isPlayingRef.current) {
        return;
      }
      stopBgMusic();
      const panicSource = ctx.createBufferSource();
      panicSource.buffer = bgBuffers.panic;
      panicSource.loop = true;

      const panicGain = ctx.createGain();
      panicGain.gain.setValueAtTime(0.001, ctx.currentTime);
      panicGain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.25);

      panicSource.connect(panicGain);
      panicGain.connect(ctx.destination);
      panicSource.start(ctx.currentTime);

      bgPanicSourceRef.current = panicSource;
      bgPanicGainRef.current = panicGain;
    } catch {
      // Continue playback even if soundtrack rendering fails
    }

    for (let beatIdx = 0; beatIdx < beats.length; beatIdx++) {
      if (playbackSessionRef.current !== sessionId || !isPlayingRef.current) {
        return;
      }

      const beat = beats[beatIdx];
      const prevBeat = beatIdx > 0 ? beats[beatIdx - 1] : null;
      const beatSlot = Math.max(1, beat.endSec - beat.startSec);

      activeBeatIndexRef.current = beatIdx;
      setActiveBeatIndex(beatIdx);

      // Strict lock: stop any prior dialogue node before starting the next scene (keeps bgMusic running continuously)
      stopAudioNodes();
      liveBrowserSubtitleRef.current = null;

      // Smoothly but noticeably crossfade from urgent panic (Scenes 1–3) to bright cheerful music at Scene 4
      if (beatIdx === beats.length - 1 && bgBuffers && !bgCheerfulSourceRef.current) {
        const switchNow = ctx.currentTime;
        if (bgPanicGainRef.current) {
          bgPanicGainRef.current.gain.cancelScheduledValues(switchNow);
          bgPanicGainRef.current.gain.setValueAtTime(
            Math.max(0.001, bgPanicGainRef.current.gain.value),
            switchNow,
          );
          bgPanicGainRef.current.gain.linearRampToValueAtTime(
            0.0001,
            switchNow + 0.36,
          );
        }
        if (bgPanicSourceRef.current) {
          try {
            bgPanicSourceRef.current.stop(switchNow + 0.4);
          } catch {
            // Already stopped
          }
        }

        const cheerfulSource = ctx.createBufferSource();
        cheerfulSource.buffer = bgBuffers.cheerful;
        cheerfulSource.loop = true;

        const cheerfulGain = ctx.createGain();
        cheerfulGain.gain.setValueAtTime(0.001, switchNow);
        cheerfulGain.gain.linearRampToValueAtTime(0.26, switchNow + 0.22);

        cheerfulSource.connect(cheerfulGain);
        cheerfulGain.connect(ctx.destination);
        cheerfulSource.start(switchNow);

        bgCheerfulSourceRef.current = cheerfulSource;
        bgCheerfulGainRef.current = cheerfulGain;
      }

      const buffer =
        voiceMode === 'gemini' ? decodedBuffersRef.current[beat.id] : undefined;

      if (buffer) {
        const maxWindow = Math.max(1.5, beatSlot - 0.35);
        const playbackRate =
          buffer.duration > maxWindow
            ? Math.min(1.25, buffer.duration / maxWindow)
            : 1.0;
        const audioLeadIn = prevBeat ? 0.35 : 0.2;
        const effectiveAudioDur = buffer.duration / playbackRate;
        const minVisualDur = Math.max(
          beatSlot,
          audioLeadIn + effectiveAudioDur + 0.25,
        );

        const audioEntry = audioMap[beat.id];
        const bounds = waveformBoundsRef.current[beat.id];
        const speechStartOffset = bounds
          ? bounds.speechStartSec / playbackRate
          : 0;
        const speechSpan = bounds
          ? Math.max(
              0.6,
              (bounds.speechEndSec - bounds.speechStartSec) / playbackRate,
            )
          : effectiveAudioDur;
        const adjustedLineTimings = audioEntry?.lineTimings?.map((lt) => ({
          startSec: Math.max(0, lt.startSec - (bounds?.speechStartSec ?? 0)),
          endSec: Math.max(0.2, lt.endSec - (bounds?.speechStartSec ?? 0)),
        }));
        const chunks = buildWordSyncedSubtitles(
          beat,
          audioLeadIn + speechStartOffset,
          speechSpan,
          adjustedLineTimings,
          playbackRate,
        );

        await new Promise<void>((resolveBeat) => {
          let beatSettled = false;
          let audioFinished = false;
          const finishBeat = () => {
            if (beatSettled) return;
            beatSettled = true;
            if (rafRef.current !== null) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
            resolveBeat();
          };
          fullAbortResolversRef.current.push(finishBeat);

          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = playbackRate;
          source.connect(ctx.destination);
          source.onended = () => {
            audioFinished = true;
          };

          const sceneStartCtxTime = ctx.currentTime;
          source.start(sceneStartCtxTime + audioLeadIn);
          activeSourcesRef.current.push(source);

          const step = () => {
            if (
              playbackSessionRef.current !== sessionId ||
              !isPlayingRef.current ||
              beatSettled
            ) {
              finishBeat();
              return;
            }

            const sceneElapsed = Math.max(
              0,
              ctx.currentTime - sceneStartCtxTime,
            );
            const frac = Math.min(1, sceneElapsed / minVisualDur);
            setCurrentSec(beat.startSec + frac * beatSlot);

            const activeChunk = chunks.find((c, cIdx) => {
              const nextStart = chunks[cIdx + 1]?.startSec ?? Infinity;
              const paddedEnd = Math.min(c.endSec + 0.12, nextStart - 0.04);
              return sceneElapsed >= c.startSec && sceneElapsed <= paddedEnd;
            });
            const subtitleLines = activeChunk
              ? activeChunk.lines.slice(0, 2)
              : [];

            const activeMusicGain =
              beatIdx === beats.length - 1
                ? bgCheerfulGainRef.current
                : bgPanicGainRef.current;
            if (activeMusicGain) {
              const targetGain = subtitleLines.length > 0 ? 0.195 : 0.265;
              activeMusicGain.gain.setTargetAtTime(
                targetGain,
                ctx.currentTime,
                0.08,
              );
            }

            const transitionAlpha =
              prevBeat && sceneElapsed < 0.45
                ? Math.min(1, sceneElapsed / 0.45)
                : 1;

            drawFullSceneFrame({
              beat,
              prevBeat,
              transitionAlpha,
              localTime: Math.min(beatSlot, frac * beatSlot),
              subtitleLines,
            });

            const maxAudioWait = audioLeadIn + effectiveAudioDur + 1.2;
            if (
              sceneElapsed >= minVisualDur &&
              (audioFinished || sceneElapsed >= maxAudioWait)
            ) {
              finishBeat();
              return;
            }

            rafRef.current = requestAnimationFrame(step);
          };

          rafRef.current = requestAnimationFrame(step);
        });
      } else {
        let speechFinished = false;
        const initialDelayMs = prevBeat ? 360 : 200;
        void speakBeatForFullVideo(beat, sessionId, initialDelayMs).finally(
          () => {
            speechFinished = true;
          },
        );

        await new Promise<void>((resolveBeat) => {
          let beatSettled = false;
          const finishBeat = () => {
            if (beatSettled) return;
            beatSettled = true;
            if (rafRef.current !== null) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
            resolveBeat();
          };
          fullAbortResolversRef.current.push(finishBeat);

          const sceneStartMs = performance.now();

          const step = (nowMs: number) => {
            if (
              playbackSessionRef.current !== sessionId ||
              !isPlayingRef.current ||
              beatSettled
            ) {
              finishBeat();
              return;
            }

            const sceneElapsed = Math.max(0, (nowMs - sceneStartMs) / 1000);
            const rawFrac = sceneElapsed / beatSlot;
            const displayFrac = speechFinished
              ? Math.min(1, rawFrac)
              : Math.min(0.96, rawFrac);
            setCurrentSec(beat.startSec + displayFrac * beatSlot);

            const subtitleLines =
              liveBrowserSubtitleRef.current?.beatId === beat.id
                ? liveBrowserSubtitleRef.current.lines
                : [];

            const activeMusicGain =
              beatIdx === beats.length - 1
                ? bgCheerfulGainRef.current
                : bgPanicGainRef.current;
            if (activeMusicGain) {
              const targetGain = subtitleLines.length > 0 ? 0.195 : 0.265;
              activeMusicGain.gain.setTargetAtTime(
                targetGain,
                ctx.currentTime,
                0.08,
              );
            }

            const transitionAlpha =
              prevBeat && sceneElapsed < 0.45
                ? Math.min(1, sceneElapsed / 0.45)
                : 1;

            drawFullSceneFrame({
              beat,
              prevBeat,
              transitionAlpha,
              localTime: Math.min(beatSlot, displayFrac * beatSlot),
              subtitleLines,
            });

            if (speechFinished && sceneElapsed >= beatSlot) {
              finishBeat();
              return;
            }

            rafRef.current = requestAnimationFrame(step);
          };

          rafRef.current = requestAnimationFrame(step);
        });
      }
    }

    if (playbackSessionRef.current === sessionId) {
      stopPlayback();
      setCurrentSec(0);
      setActiveBeatIndex(0);
      drawFrame(0);
    }
  }, [
    audioMap,
    beats,
    drawFrame,
    drawFullSceneFrame,
    ensureBgMusicBuffers,
    speakBeatForFullVideo,
    stopAudioNodes,
    stopBgMusic,
    stopPlayback,
    voiceMode,
  ]);

  const handleTogglePlayFull = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      void playFullVideo();
    }
  };

  const handlePlaySingleBeat = (beat: StoryboardBeat, idx: number) => {
    setActiveBeatIndex(idx);
    setCurrentSec(beat.startSec);
    playRange(beat.startSec, beat.endSec);
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    stopPlayback();
    setExportError(null);
    isExportingRef.current = true;
    setIsExporting(true);
    setExportProgressSec(0);

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const streamDest = ctx.createMediaStreamDestination();
      const canvasStream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...streamDest.stream.getAudioTracks(),
      ]);

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      const chosenMime =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

      const recorder = chosenMime
        ? new MediaRecorder(combinedStream, { mimeType: chosenMime })
        : new MediaRecorder(combinedStream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      const exportTotalSec = totalDurationSec + 2.0; // +2s credit end-card

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(
            new Blob(chunks, {
              type: chosenMime || 'video/webm',
            }),
          );
        };
      });

      recorder.start(250);
      await scheduleBeatAudio(0, totalDurationSec, streamDest);

      // Mix panic music (Scenes 1–3) transitioning smoothly into cheerful music (Scene 4)
      try {
        const bgBuffers = await ensureBgMusicBuffers(ctx.sampleRate);
        const exportNow = ctx.currentTime;
        const scene4StartSec = beats[beats.length - 1]?.startSec ?? 23;
        const musicVol = 0.22;

        const panicSource = ctx.createBufferSource();
        panicSource.buffer = bgBuffers.panic;
        panicSource.loop = true;

        const panicGain = ctx.createGain();
        panicGain.gain.setValueAtTime(0.001, exportNow);
        panicGain.gain.linearRampToValueAtTime(musicVol, exportNow + 0.25);
        panicGain.gain.setValueAtTime(musicVol, exportNow + scene4StartSec);
        panicGain.gain.linearRampToValueAtTime(
          0.0001,
          exportNow + scene4StartSec + 0.36,
        );

        panicSource.connect(panicGain);
        panicGain.connect(streamDest);
        panicSource.start(exportNow);
        panicSource.stop(exportNow + scene4StartSec + 0.42);
        bgPanicSourceRef.current = panicSource;
        bgPanicGainRef.current = panicGain;

        const cheerfulSource = ctx.createBufferSource();
        cheerfulSource.buffer = bgBuffers.cheerful;
        cheerfulSource.loop = true;

        const cheerfulGain = ctx.createGain();
        cheerfulGain.gain.setValueAtTime(0.001, exportNow + scene4StartSec);
        cheerfulGain.gain.linearRampToValueAtTime(
          musicVol + 0.015,
          exportNow + scene4StartSec + 0.22,
        );
        cheerfulGain.gain.setValueAtTime(
          musicVol + 0.015,
          exportNow + Math.max(scene4StartSec + 0.5, exportTotalSec - 1.5),
        );
        cheerfulGain.gain.linearRampToValueAtTime(
          0.0001,
          exportNow + exportTotalSec,
        );

        cheerfulSource.connect(cheerfulGain);
        cheerfulGain.connect(streamDest);
        cheerfulSource.start(exportNow + scene4StartSec);
        bgCheerfulSourceRef.current = cheerfulSource;
        bgCheerfulGainRef.current = cheerfulGain;
      } catch {
        // Proceed with export if background score cannot be mixed
      }

      const startMs = performance.now();
      await new Promise<void>((resolve) => {
        const renderLoop = (nowMs: number) => {
          const elapsed = (nowMs - startMs) / 1000;
          setExportProgressSec(Math.min(exportTotalSec, elapsed));
          drawFrame(elapsed, true);
          if (elapsed >= exportTotalSec) {
            resolve();
            return;
          }
          requestAnimationFrame(renderLoop);
        };
        requestAnimationFrame(renderLoop);
      });

      stopAudioNodes();
      stopBgMusic();
      recorder.stop();
      const videoBlob = await recordingDone;

      const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
      const url = URL.createObjectURL(videoBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TheExamPanic-30s-film.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setCurrentSec(0);
      drawFrame(0);
      onDownloadComplete?.();
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'Could not export video in this browser.',
      );
    } finally {
      stopAudioNodes();
      stopBgMusic();
      isExportingRef.current = false;
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 16:9 Video Canvas Stage */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE0D6] bg-[#161D1A] shadow-sm">
        <div className="relative aspect-video w-full">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="h-full w-full object-contain"
          />

          {isExporting && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 px-6 text-center text-white">
              <p className="font-display text-2xl font-bold">
                Rendering your 30-second video...
              </p>
              <p className="mt-2 font-mono text-base text-white/85 tabular-nums">
                {exportProgressSec.toFixed(1)}s / {(totalDurationSec + 2).toFixed(0)}s
              </p>
              <div className="mt-4 h-2.5 w-full max-w-sm overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full bg-[#4FA88E] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      (exportProgressSec / (totalDurationSec + 2)) * 100,
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 4-Beat Segmented Scrubber */}
        <div className="border-t border-white/10 bg-[#1B2420] px-4 py-3 text-white">
          <div className="grid grid-cols-4 gap-1.5">
            {beats.map((beat, idx) => {
              const slotLen = beat.endSec - beat.startSec;
              const fillPct =
                currentSec >= beat.endSec
                  ? 100
                  : currentSec <= beat.startSec
                    ? 0
                    : ((currentSec - beat.startSec) / slotLen) * 100;

              return (
                <button
                  key={beat.id}
                  type="button"
                  disabled={isExporting}
                  onClick={() => handlePlaySingleBeat(beat, idx)}
                  className="group text-left cursor-pointer"
                >
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full bg-[#5BB89E] transition-all"
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                  <p
                    className={`mt-1.5 text-xs font-medium truncate ${
                      activeBeatIndex === idx ? 'text-white' : 'text-white/65'
                    }`}
                  >
                    {beat.label} · {beat.timeRange}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Primary Player Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isExporting}
            onClick={handleTogglePlayFull}
            className="inline-flex min-h-[54px] flex-1 sm:flex-initial items-center justify-center gap-2.5 rounded-2xl bg-[#265347] px-7 py-3.5 text-lg font-semibold text-white hover:bg-[#1E4339] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isPlaying ? (
              <>
                <Pause className="h-5 w-5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-5 w-5" aria-hidden="true" />
                <span>Play 30s Video</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => {
              stopPlayback();
              setCurrentSec(0);
              setActiveBeatIndex(0);
              drawFrame(0);
            }}
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-[#D4DBD1] bg-white px-5 py-3.5 text-base font-semibold text-[#303B36] hover:bg-[#F2F5F0] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
            <span>Restart</span>
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4">
          <span className="font-mono text-base font-semibold text-[#44504A] tabular-nums">
            {currentSec.toFixed(1)}s / {totalDurationSec}s
          </span>

          {showDownloadButton && (
            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportVideo}
              className="inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border border-[#265347] bg-[#EBF2EE] px-6 py-3.5 text-base font-semibold text-[#1E4339] hover:bg-[#DCE9E2] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="h-5 w-5" aria-hidden="true" />
              <span>{isExporting ? 'Exporting...' : 'Download Video'}</span>
            </button>
          )}
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-xl border border-[#F3C5C5] bg-[#FDF2F2] p-4 text-sm font-medium text-[#9B1C1C]"
        >
          {exportError}
        </div>
      )}

      {/* Individual Beat Clip Buttons (Screen 4) */}
      {showBeatSelectors && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {beats.map((beat, idx) => {
            const isActive = activeBeatIndex === idx && isPlaying;
            return (
              <button
                key={beat.id}
                type="button"
                disabled={isExporting}
                onClick={() => handlePlaySingleBeat(beat, idx)}
                className={`min-h-[64px] rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#265347] bg-[#EEF4F0]'
                    : 'border-[#E2E5DD] bg-white hover:bg-[#F7F8F5]'
                }`}
              >
                <p className="text-xs font-semibold text-[#5A6560] tabular-nums">
                  Clip {idx + 1} · {beat.timeRange}
                </p>
                <p className="mt-1 font-display text-base font-bold text-[#1C2421]">
                  Play {beat.label}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
