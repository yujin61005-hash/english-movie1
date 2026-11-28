import { Buffer } from 'node:buffer';

export interface LineTiming {
  startSec: number;
  endSec: number;
}

export function parseWavDurationSec(wavBuffer: Buffer): number {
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

export function stitchWithTimings(
  partBuffers: Buffer[],
  gapBytes: number,
): { stitched: Buffer; timings: LineTiming[] } {
  if (partBuffers.length === 0) {
    return { stitched: Buffer.alloc(0), timings: [] };
  }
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
  const timings: LineTiming[] = [];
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
    if (idx < partBuffers.length - 1 && gapBytes > 0) {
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
}
