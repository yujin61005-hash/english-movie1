import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(apiVersion?: string) {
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

interface ExpressionInput {
  expression: string;
  koreanMeaning: string;
  movie: string;
}

interface SceneInput {
  place: string;
  characters: string;
  situation: string;
  style: string;
}

interface BeatLine {
  speaker: 'Student' | 'Friend';
  text: string;
}

interface BeatInput {
  id: 'hook' | 'problem' | 'turn' | 'close';
  label: string;
  timeRange: string;
  startSec: number;
  endSec: number;
  sceneDescription: string;
  lines: BeatLine[];
  usedExpressions: string[];
}

function parseWavDurationSec(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 3.0;
  try {
    const byteRate = wavBuffer.readUInt32LE(28);
    const dataSize = wavBuffer.length - 44;
    if (byteRate > 0) {
      return Number((dataSize / byteRate).toFixed(2));
    }
  } catch {
    // Fallback to default 24kHz 16-bit mono calculation
  }
  return Number(((wavBuffer.length - 44) / 48000).toFixed(2));
}

function concatWavBuffers(buffers: Buffer[]): Buffer {
  if (buffers.length === 0) return Buffer.alloc(0);
  if (buffers.length === 1) return buffers[0];

  const header = Buffer.from(buffers[0].subarray(0, 44));
  // 150ms silence at 24kHz, 16-bit mono = 7200 bytes
  const gap = Buffer.alloc(7200);
  const pcmParts: Buffer[] = [];

  buffers.forEach((buf, idx) => {
    if (buf.length > 44) {
      pcmParts.push(buf.subarray(44));
      if (idx < buffers.length - 1) {
        pcmParts.push(gap);
      }
    }
  });

  const combinedPcm = Buffer.concat(pcmParts);
  const totalFileSize = 44 + combinedPcm.length;
  header.writeUInt32LE(totalFileSize - 8, 4);
  header.writeUInt32LE(combinedPcm.length, 40);
  return Buffer.concat([header, combinedPcm]);
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function generateStoryboardJson(
  ai: ReturnType<typeof getAiClient>,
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
        if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to generate storyboard.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.post('/api/storyboard/generate', async (req, res) => {
    try {
      const { expressions, scene } = req.body as {
        expressions: ExpressionInput[];
        scene: SceneInput;
      };

      if (!Array.isArray(expressions) || expressions.length < 5) {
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
      res.json({ beats: parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate storyboard.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/storyboard/regenerate-beat', async (req, res) => {
    try {
      const { beat, allBeats, expressions, scene } = req.body as {
        beat: BeatInput;
        allBeats: BeatInput[];
        expressions: ExpressionInput[];
        scene: SceneInput;
      };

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
  .map((b) => `  - ${b.label} (${b.timeRange}): ${b.lines.map((l) => `${l.speaker}: "${l.text}"`).join(' / ')}`)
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
        sceneDescription: string;
        lines: BeatLine[];
      };

      const sanitizedLines: BeatLine[] = (parsed.lines ?? []).map((l) => ({
        speaker: l.speaker === 'Friend' ? 'Friend' : 'Student',
        text: String(l.text ?? '').trim(),
      }));

      res.json({
        beat: {
          ...beat,
          sceneDescription: parsed.sceneDescription || beat.sceneDescription,
          lines: sanitizedLines.length > 0 ? sanitizedLines : beat.lines,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to regenerate beat.';
      res.status(500).json({ error: message });
    }
  });

  const ttsCache = new Map<
    string,
    {
      wavBase64: string;
      durationSec: number;
      lineTimings?: Array<{ startSec: number; endSec: number }>;
    }
  >();

  app.post('/api/tts/beat', async (req, res) => {
    try {
      const { beatId, lines } = req.body as {
        beatId: string;
        lines: BeatLine[];
      };

      const validLines = (lines ?? [])
        .map((l) => ({
          speaker: l.speaker === 'Friend' ? ('Friend' as const) : ('Student' as const),
          text: String(l.text ?? '').trim(),
        }))
        .filter((l) => l.text.length > 0);

      if (validLines.length === 0) {
        res.status(400).json({ error: 'At least one spoken line is required for TTS.' });
        return;
      }

      const cacheKey = `${beatId}:${JSON.stringify(validLines)}`;
      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const ai = getAiClient('v1alpha');
      const uniqueSpeakers = Array.from(new Set(validLines.map((l) => l.speaker)));

      const synthesizeSingle = async (
        modelName: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
        text: string,
        speaker: 'Student' | 'Friend',
      ): Promise<Buffer> => {
        const stylePrompt =
          speaker === 'Friend'
            ? 'Friendly, relaxed young female college classmate speaking clear natural English with warm amusement'
            : beatId === 'hook' || beatId === 'problem'
              ? 'Hurried, panicked young male college student speaking clear, natural everyday English'
              : 'Expressive young male college student speaking clear, natural everyday English';

        const r = await ai.models.generateContent({
          model: modelName,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text,
                  speechMetadata: { style: stylePrompt },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: speaker === 'Friend' ? 'Kore' : 'Puck',
                },
              },
            },
          },
        });
        const b64 = r.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!b64) {
          throw new Error('Voice model returned empty audio data.');
        }
        return Buffer.from(b64, 'base64');
      };

      let wavBuffer: Buffer;
      let lineTimings: Array<{ startSec: number; endSec: number }> | undefined;

      const stitchWithTimings = (
        partBuffers: Buffer[],
        gapBytes: number,
      ): { stitched: Buffer; timings: Array<{ startSec: number; endSec: number }> } => {
        if (partBuffers.length === 1) {
          const dur = parseWavDurationSec(partBuffers[0]);
          return {
            stitched: partBuffers[0],
            timings: [{ startSec: 0, endSec: dur }],
          };
        }
        const header = Buffer.from(partBuffers[0].subarray(0, 44));
        const gapBuf = Buffer.alloc(gapBytes);
        const gapSec = gapBytes / 48000;
        const pcmParts: Buffer[] = [];
        const timings: Array<{ startSec: number; endSec: number }> = [];
        let cursor = 0;

        partBuffers.forEach((buf, idx) => {
          const dur = parseWavDurationSec(buf);
          timings.push({
            startSec: Number(cursor.toFixed(2)),
            endSec: Number((cursor + dur).toFixed(2)),
          });
          cursor += dur;
          if (buf.length > 44) {
            pcmParts.push(buf.subarray(44));
          }
          if (idx < partBuffers.length - 1) {
            pcmParts.push(gapBuf);
            cursor += gapSec;
          }
        });

        const combinedPcm = Buffer.concat(pcmParts);
        header.writeUInt32LE(44 + combinedPcm.length - 8, 4);
        header.writeUInt32LE(combinedPcm.length, 40);
        return {
          stitched: Buffer.concat([header, combinedPcm]),
          timings,
        };
      };

      if (uniqueSpeakers.length >= 2) {
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-3.8-flash-tts',
            contents: [
              {
                role: 'user',
                parts: validLines.map((line) => ({
                  text: `${line.speaker}: ${line.text}`,
                  speechMetadata: {
                    speaker: line.speaker,
                    style:
                      line.speaker === 'Student'
                        ? 'Expressive young male college student speaking clear natural everyday English, surprised or panicked'
                        : 'Friendly, relaxed young female college classmate speaking clear natural English with warm amusement',
                  },
                })),
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                multiSpeakerVoiceConfig: {
                  speakerVoiceConfigs: [
                    {
                      speaker: 'Student',
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: 'Puck' },
                      },
                    },
                    {
                      speaker: 'Friend',
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: 'Kore' },
                      },
                    },
                  ],
                },
              },
            },
          });
          const b64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (!b64) throw new Error('Empty multi-speaker audio');
          wavBuffer = Buffer.from(b64, 'base64');
        } catch {
          const partBuffers: Buffer[] = [];
          for (const line of validLines) {
            const buf = await synthesizeSingle(
              'gemini-3.8-flash-lite-tts',
              line.text,
              line.speaker,
            );
            partBuffers.push(buf);
          }
          const stitched = stitchWithTimings(partBuffers, 19200); // 400ms
          wavBuffer = stitched.stitched;
          lineTimings = stitched.timings;
        }
      } else {
        const singleSpeaker = uniqueSpeakers[0] === 'Friend' ? 'Friend' : 'Student';
        const synthesizeBeatLines = async (
          modelName: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
        ) => {
          const partBuffers: Buffer[] = [];
          for (const line of validLines) {
            const buf = await synthesizeSingle(modelName, line.text, singleSpeaker);
            partBuffers.push(buf);
          }
          const gapBytes = validLines.length > 1 ? 36000 : 0; // 750ms pause between sentences
          return stitchWithTimings(partBuffers, gapBytes);
        };

        try {
          const resObj = await synthesizeBeatLines('gemini-3.8-flash-lite-tts');
          wavBuffer = resObj.stitched;
          lineTimings = resObj.timings;
        } catch (err) {
          const rawMsg = err instanceof Error ? err.message : String(err);
          if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
            const resObj = await synthesizeBeatLines('gemini-3.8-flash-tts');
            wavBuffer = resObj.stitched;
            lineTimings = resObj.timings;
          } else {
            throw err;
          }
        }
      }

      const durationSec = parseWavDurationSec(wavBuffer);
      const payload = {
        wavBase64: wavBuffer.toString('base64'),
        durationSec,
        ...(lineTimings ? { lineTimings } : {}),
      };
      ttsCache.set(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Failed to generate English voice.';
      if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Gemini TTS free-tier daily quota reached (10 requests/day). Select a billing-enabled API key in Settings > Secrets for higher quota, or switch to Browser English Voice below to continue previewing.',
        });
        return;
      }
      res.status(500).json({ error: rawMsg });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith('/api/')) {
        const status =
          typeof (err as { status?: number })?.status === 'number'
            ? (err as { status: number }).status
            : 500;
        const message =
          err instanceof Error ? err.message : 'Internal server error.';
        res.status(status).json({ error: message });
        return;
      }
      next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TheExamPanic server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
