import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface ExpressionInput {
  expression: string;
  koreanMeaning: string;
  movie: string;
}

export interface SceneInput {
  place: string;
  characters: string;
  situation: string;
  style: string;
}

export interface BeatLine {
  speaker: 'Student' | 'Friend';
  text: string;
}

export interface BeatInput {
  id: 'hook' | 'problem' | 'turn' | 'close';
  label: string;
  timeRange: string;
  startSec: number;
  endSec: number;
  sceneDescription: string;
  lines: BeatLine[];
  usedExpressions: string[];
}

const ALLOWED_BEAT_IDS = new Set<BeatInput['id']>([
  'hook',
  'problem',
  'turn',
  'close',
]);

export function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment variables.');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export function sanitizeExpressions(raw: unknown): ExpressionInput[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 20)
    .map((item) => {
      const obj =
        item && typeof item === 'object'
          ? (item as Record<string, unknown>)
          : {};
      return {
        expression: String(obj.expression ?? '').trim().slice(0, 200),
        koreanMeaning: String(obj.koreanMeaning ?? '').trim().slice(0, 200),
        movie: String(obj.movie ?? '').trim().slice(0, 150),
      };
    })
    .filter((item) => item.expression.length > 0);
}

export function sanitizeScene(raw: unknown): SceneInput {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    place: String(obj.place ?? '').trim().slice(0, 300),
    characters: String(obj.characters ?? '').trim().slice(0, 300),
    situation: String(obj.situation ?? '').trim().slice(0, 500),
    style: String(obj.style ?? '').trim().slice(0, 100),
  };
}

export function sanitizeLines(raw: unknown): BeatLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .map((item) => {
      const obj =
        item && typeof item === 'object'
          ? (item as Record<string, unknown>)
          : {};
      return {
        speaker:
          obj.speaker === 'Friend' ? ('Friend' as const) : ('Student' as const),
        text: String(obj.text ?? '').trim().slice(0, 400),
      };
    })
    .filter((line) => line.text.length > 0);
}

export function sanitizeBeat(raw: unknown): BeatInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const idStr = String(obj.id ?? '');
  if (!ALLOWED_BEAT_IDS.has(idStr as BeatInput['id'])) {
    return null;
  }
  const usedExpressions = Array.isArray(obj.usedExpressions)
    ? obj.usedExpressions
        .slice(0, 10)
        .map((e) => String(e ?? '').trim().slice(0, 200))
        .filter(Boolean)
    : [];

  return {
    id: idStr as BeatInput['id'],
    label: String(obj.label ?? '').trim().slice(0, 40),
    timeRange: String(obj.timeRange ?? '').trim().slice(0, 40),
    startSec: Number.isFinite(Number(obj.startSec)) ? Number(obj.startSec) : 0,
    endSec: Number.isFinite(Number(obj.endSec)) ? Number(obj.endSec) : 7,
    sceneDescription: String(obj.sceneDescription ?? '').trim().slice(0, 600),
    lines: sanitizeLines(obj.lines),
    usedExpressions,
  };
}

export async function generateStoryboardJson(
  ai: GoogleGenAI,
  prompt: string,
  responseSchema: Record<string, unknown>,
): Promise<string> {
  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError: unknown;

  for (const modelName of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const config: Record<string, unknown> = {
          responseMimeType: 'application/json',
          responseSchema,
        };
        if (modelName === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        const response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config,
        });
        return (response.text ?? '').trim();
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('429')
        ) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Failed to generate storyboard.');
}
