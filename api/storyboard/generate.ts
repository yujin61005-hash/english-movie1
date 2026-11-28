import { Type } from '@google/genai';
import {
  generateStoryboardJson,
  getAiClient,
  sanitizeExpressions,
  sanitizeScene,
  stripJsonFences,
  type BeatInput,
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

    const expressions = sanitizeExpressions(body.expressions);
    const scene = sanitizeScene(body.scene);

    if (expressions.length < 5) {
      res.status(400).json({ error: 'At least 5 expressions are required.' });
      return;
    }

    const ai = getAiClient();
    const exprListText = expressions
      .map(
        (e, idx) =>
          `${idx + 1}. "${e.expression}" (Korean meaning: ${e.koreanMeaning}, Movie: ${e.movie})`,
      )
      .join('\n');

    const prompt = `You are a friendly short-film writer helping Korean university students learn everyday English through 30-second animated clips.

Write a 4-beat 30-second storyboard for this scenario:
- Place: ${scene.place}
- Characters: ${scene.characters}
- Situation: ${scene.situation}
- Visual style: ${scene.style}

Expressions to include:
${exprListText}

STRICT RULES:
1. Split the 30-second film into 4 beats:
   - Beat 1: id="hook", label="Hook", timeRange="0–7s", startSec=0, endSec=7
   - Beat 2: id="problem", label="Problem", timeRange="7–15s", startSec=7, endSec=15
   - Beat 3: id="turn", label="Turn", timeRange="15–23s", startSec=15, endSec=23
   - Beat 4: id="close", label="Close", timeRange="23–30s", startSec=23, endSec=30
2. You MUST include EVERY expression from the list above EXACTLY as typed (exact spelling and capitalization) inside the spoken dialogue lines across the 4 beats.
3. Keep the TOTAL word count of all spoken English dialogue lines across ALL 4 beats combined strictly between 60 and 70 words.
4. Speakers can only be "Student" or "Friend".
5. Family-friendly only. No real people, celebrities, movie characters, brand logos, or copyrighted music.`;

    const rawText = await generateStoryboardJson(ai, prompt, {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          timeRange: { type: Type.STRING },
          startSec: { type: Type.INTEGER },
          endSec: { type: Type.INTEGER },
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
          usedExpressions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'id',
          'label',
          'timeRange',
          'startSec',
          'endSec',
          'sceneDescription',
          'lines',
          'usedExpressions',
        ],
      },
    });

    const parsed = JSON.parse(stripJsonFences(rawText || '[]')) as BeatInput[];
    res.status(200).json({ beats: parsed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to generate storyboard.';
    res.status(500).json({ error: message });
  }
}
