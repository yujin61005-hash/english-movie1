import { Buffer } from 'node:buffer';
import { getAiClient, sanitizeLines } from '../_lib/gemini.js';
import {
  parseJsonBody,
  requireMethod,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/http.js';
import {
  parseWavDurationSec,
  stitchWithTimings,
  type LineTiming,
} from '../_lib/wav.js';

interface CachedTtsPayload {
  wavBase64: string;
  durationSec: number;
  lineTimings?: LineTiming[];
}

const MAX_CACHE_ENTRIES = 50;
const ttsCache = new Map<string, CachedTtsPayload>();

function setCachedTts(key: string, value: CachedTtsPayload) {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsCache.delete(oldestKey);
    }
  }
  ttsCache.set(key, value);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!requireMethod(req, res, 'POST')) return;

  try {
    const body = parseJsonBody(req);
    if (!body) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }

    const beatId = String(body.beatId ?? '').trim().slice(0, 40) || 'hook';
    const validLines = sanitizeLines(body.lines);

    if (validLines.length === 0) {
      res
        .status(400)
        .json({ error: 'At least one spoken line is required for TTS.' });
      return;
    }

    const cacheKey = `${beatId}:${JSON.stringify(validLines)}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.status(200).json(cached);
      return;
    }

    const ai = getAiClient('v1alpha');
    const uniqueSpeakers = Array.from(
      new Set(validLines.map((l) => l.speaker)),
    );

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
    let lineTimings: LineTiming[] | undefined;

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
        const b64 =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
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
      const singleSpeaker =
        uniqueSpeakers[0] === 'Friend' ? 'Friend' : 'Student';
      const synthesizeBeatLines = async (
        modelName: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
      ) => {
        const partBuffers: Buffer[] = [];
        for (const line of validLines) {
          const buf = await synthesizeSingle(
            modelName,
            line.text,
            singleSpeaker,
          );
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
    const payload: CachedTtsPayload = {
      wavBase64: wavBuffer.toString('base64'),
      durationSec,
      ...(lineTimings ? { lineTimings } : {}),
    };
    setCachedTts(cacheKey, payload);
    res.status(200).json(payload);
  } catch (err) {
    const rawMsg =
      err instanceof Error ? err.message : 'Failed to generate English voice.';
    if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error:
          'Gemini TTS free-tier daily quota reached (10 requests/day). Configure a billing-enabled GEMINI_API_KEY environment variable for higher quota, or switch to Browser English Voice below to continue previewing.',
      });
      return;
    }
    res.status(500).json({ error: rawMsg });
  }
}
