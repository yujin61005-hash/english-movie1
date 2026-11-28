import { Type } from '@google/genai';
import {
  generateStoryboardJson,
  getAiClient,
  sanitizeBeat,
  sanitizeExpressions,
  sanitizeScene,
  stripJsonFences,
  type BeatInput,
  type BeatLine,
} from '../_lib/gemini.js';
import {
  parseJsonBody,
  requireMethod,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/http.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!requireMethod(req, res, 'POST')) return;

  try {
    const body = parseJsonBody(req);
    if (!body) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }

    const beat = sanitizeBeat(body.beat);
    if (!beat) {
      res.status(400).json({ error: 'Valid storyboard beat is required.' });
      return;
    }

    const allBeats: BeatInput[] = Array.isArray(body.allBeats)
      ? body.allBeats
          .slice(0, 8)
          .map((item) => sanitizeBeat(item))
          .filter((item): item is BeatInput => item !== null)
      : [];

    const expressions = sanitizeExpressions(body.expressions);
    const scene = sanitizeScene(body.scene);

    const ai = getAiClient();
    const otherWords = allBeats
      .filter((b) => b.id !== beat.id)
      .flatMap((b) => b.lines)
      .map((l) => l.text.trim())
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;

    const targetMin = Math.max(8, 60 - otherWords);
    const targetMax = Math.max(targetMin + 4, 70 - otherWords);

    const requiredInThisBeat =
      beat.usedExpressions.length > 0
        ? beat.usedExpressions
        : expressions.slice(0, 1).map((e) => e.expression);

    const prompt = `Rewrite ONLY Beat "${beat.label}" (${beat.timeRange}) of a 30-second English learning short film.

Context:
- Place: ${scene.place}
- Characters: ${scene.characters}
- Situation: ${scene.situation}
- Other beats for continuity:
${allBeats
  .filter((b) => b.id !== beat.id)
  .map(
    (b) =>
      `  - ${b.label} (${b.timeRange}): ${b.lines.map((l) => `${l.speaker}: "${l.text}"`).join(' / ')}`,
  )
  .join('\n')}

Requirements for this regenerated beat:
1. Keep the scene fresh and expressive, matching the characters and story continuity.
2. You MUST include these expressions EXACTLY as typed: ${requiredInThisBeat.map((e) => `"${e}"`).join(', ')}.
3. Keep the spoken lines in this beat between ${targetMin} and ${targetMax} words so the entire 4-beat script stays within 60–70 total words.
4. Speakers must only be "Student" or "Friend".
5. Family-friendly, no real people, celebrities, movie characters, or brand logos.`;

    const rawText = await generateStoryboardJson(ai, prompt, {
      type: Type.OBJECT,
      properties: {
        sceneDescription: { type: Type.STRING },
        lines: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              speaker: { type: Type.STRING },
              text: { type: Type.STRING },
            },
            required: ['speaker', 'text'],
          },
        },
      },
      required: ['sceneDescription', 'lines'],
    });

    const parsed = JSON.parse(stripJsonFences(rawText || '{}')) as {
      sceneDescription?: string;
      lines?: BeatLine[];
    };

    const sanitizedLines: BeatLine[] = (parsed.lines ?? []).map((l) => ({
      speaker: l.speaker === 'Friend' ? 'Friend' : 'Student',
      text: String(l.text ?? '').trim(),
    }));

    res.status(200).json({
      beat: {
        ...beat,
        sceneDescription: parsed.sceneDescription || beat.sceneDescription,
        lines: sanitizedLines.length > 0 ? sanitizedLines : beat.lines,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to regenerate beat.';
    res.status(500).json({ error: message });
  }
}
