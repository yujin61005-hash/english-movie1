import type { ExpressionItem, StoryboardBeat } from '../types';

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function countBeatWords(beat: StoryboardBeat): number {
  return beat.lines.reduce((sum, line) => sum + countWords(line.text), 0);
}

export function countTotalWords(beats: StoryboardBeat[]): number {
  return beats.reduce((sum, beat) => sum + countBeatWords(beat), 0);
}

export function getBeatFullText(beat: StoryboardBeat): string {
  return beat.lines
    .map((l) => l.text.trim())
    .filter(Boolean)
    .join(' ');
}

export function findMatchedExpressions(
  text: string,
  expressions: ExpressionItem[],
): string[] {
  return expressions
    .map((e) => e.expression.trim())
    .filter((expr) => expr.length > 0 && text.includes(expr));
}

export function getMissingExpressions(
  beats: StoryboardBeat[],
  expressions: ExpressionItem[],
): ExpressionItem[] {
  const combinedText = beats.map(getBeatFullText).join('\n');
  return expressions.filter((e) => {
    const target = e.expression.trim();
    return target.length > 0 && !combinedText.includes(target);
  });
}

export interface SubtitleChunk {
  lineIndex: number;
  lines: [string] | [string, string];
  words: string[];
  startSec: number;
  endSec: number;
}

function wrapIntoTwoLinePages(rawWords: string[], maxCharsPerLine = 42): string[][][] {
  const wrappedLines: string[][] = [];
  let currentLine: string[] = [];
  let currentLen = 0;

  for (const word of rawWords) {
    const addLen = currentLine.length === 0 ? word.length : word.length + 1;
    if (currentLine.length > 0 && currentLen + addLen > maxCharsPerLine) {
      wrappedLines.push(currentLine);
      currentLine = [word];
      currentLen = word.length;
    } else {
      currentLine.push(word);
      currentLen += addLen;
    }
  }
  if (currentLine.length > 0) {
    wrappedLines.push(currentLine);
  }

  const pages: string[][][] = [];
  for (let i = 0; i < wrappedLines.length; i += 2) {
    pages.push(wrappedLines.slice(i, i + 2));
  }
  return pages;
}

/**
 * Splits each DialogueLine independently into chunks of at most 2 lines
 * and inserts a brief silent pause gap between separate lines so they never overlap.
 */
export function buildWordSyncedSubtitles(
  beat: StoryboardBeat,
  audioStartSec: number,
  audioDurationSec: number,
  lineTimings?: Array<{ startSec: number; endSec: number }>,
  playbackRate = 1.0,
): SubtitleChunk[] {
  const validLines = beat.lines
    .map((l, idx) => ({
      lineIndex: idx,
      words: l.text.trim().split(/\s+/).filter(Boolean),
    }))
    .filter((entry) => entry.words.length > 0);

  if (validLines.length === 0) return [];

  const pauseBetweenLinesSec =
    validLines.length > 1 ? (beat.id === 'problem' ? 0.75 : 0.4) : 0;
  const totalPauseSec = pauseBetweenLinesSec * (validLines.length - 1);
  const safeTotalDur = Math.max(1.2, audioDurationSec);
  const speakingBudgetSec = Math.max(0.8, safeTotalDur - totalPauseSec);

  const lineWeights = validLines.map((entry) =>
    entry.words.reduce((sum, w) => sum + Math.max(2, w.length) + 2, 0),
  );
  const totalWeight = lineWeights.reduce((a, b) => a + b, 0);

  const result: SubtitleChunk[] = [];
  let cursorSec = audioStartSec;

  validLines.forEach((entry, idx) => {
    const exactTiming = lineTimings?.[idx];
    const lineStart = exactTiming
      ? audioStartSec + exactTiming.startSec / playbackRate
      : cursorSec;
    const lineWeight = lineWeights[idx];
    const estimatedDurSec = (lineWeight / totalWeight) * speakingBudgetSec;
    const lineDurSec = exactTiming
      ? Math.max(0.4, (exactTiming.endSec - exactTiming.startSec) / playbackRate)
      : estimatedDurSec;

    const pages = wrapIntoTwoLinePages(entry.words);
    const wordWeights = entry.words.map((w) => Math.max(2, w.length) + 2);
    let pageCursorWeight = 0;
    let globalWordIdx = 0;

    pages.forEach((pageLines) => {
      const pageWords = pageLines.flat();
      const startWeight = pageCursorWeight;
      for (let i = 0; i < pageWords.length; i++) {
        pageCursorWeight += wordWeights[globalWordIdx] ?? 4;
        globalWordIdx++;
      }
      const endWeight = pageCursorWeight;

      const startSec = lineStart + (startWeight / lineWeight) * lineDurSec;
      const endSec = lineStart + (endWeight / lineWeight) * lineDurSec;

      const lineStrings = pageLines.map((ws) => ws.join(' '));
      const formattedLines: [string] | [string, string] =
        lineStrings.length >= 2 ? [lineStrings[0], lineStrings[1]] : [lineStrings[0] ?? ''];

      result.push({
        lineIndex: entry.lineIndex,
        lines: formattedLines,
        words: pageWords,
        startSec,
        endSec,
      });
    });

    cursorSec += lineDurSec + (idx < validLines.length - 1 ? pauseBetweenLinesSec : 0);
  });

  return result;
}
