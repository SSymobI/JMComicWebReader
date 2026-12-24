import { SCRAMBLE_268850, SCRAMBLE_421926 } from '#shared/jm/constants';
import { md5Hex } from '#shared/jm/crypto';

export interface StripSlice {
  srcY: number;
  srcH: number;
  dstY: number;
}

export function getNum(scrambleId: number, photoId: string | number, filename: string): number {
  if (filename.toLowerCase().endsWith('.gif')) {
    return 0;
  }
  const sid = Number(scrambleId);
  const aid = Number(photoId);
  if (!Number.isFinite(sid) || !Number.isFinite(aid)) {
    return 0;
  }
  if (aid < sid) {
    return 0;
  }
  if (aid < SCRAMBLE_268850) {
    return 10;
  }
  const x = aid < SCRAMBLE_421926
    ? 10
    : 8;
  const dot = filename.lastIndexOf('.');
  const stem = dot > 0
    ? filename.slice(0, dot)
    : filename;
  const hex = md5Hex(`${aid}${stem}`);
  return (hex.charCodeAt(hex.length - 1) % x) * 2 + 2;
}

export function buildStripPlan(height: number, num: number): StripSlice[] {
  if (
    !Number.isFinite(height)
    || !Number.isFinite(num)
    || !Number.isInteger(height)
    || !Number.isInteger(num)
    || height <= 0
    || num <= 0
  ) {
    return [];
  }
  const base = Math.floor(height / num);
  const over = height % num;
  const plan: StripSlice[] = [];
  for (let index = 0; index < num; index++) {
    plan.push({
      srcY: height - base * (index + 1) - over,
      srcH: base + (index === 0
        ? over
        : 0),
      dstY: base * index + (index > 0
        ? over
        : 0),
    });
  }
  return plan;
}
