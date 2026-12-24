import type { StripSlice } from './scramble';
import { buildStripPlan } from './scramble';

export function drawScrambled(
  ctx: Pick<CanvasRenderingContext2D, 'drawImage'>,
  source: CanvasImageSource,
  width: number,
  height: number,
  num: number,
): StripSlice[] {
  const plan = buildStripPlan(height, num);
  for (const strip of plan) {
    if (strip.srcH <= 0) {
      continue;
    }
    ctx.drawImage(source, 0, strip.srcY, width, strip.srcH, 0, strip.dstY, width, strip.srcH);
  }
  return plan;
}
