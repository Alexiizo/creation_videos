// The written hook: the sentence that stops the scroll, on screen from the very FIRST frame (the frame people see while
// scrolling, and the default cover), in a tilted sticker at the top. It leaves with a quick pop when the video gets going.

import { clamp, ease } from '../core/math';
import { TOP_BAND } from '../frame';
import type { Timeline } from '../timeline/types';
import { fitText, font } from './text';

type Ctx = CanvasRenderingContext2D;

const SIZE = { max: 78, min: 52 };
const MAX_WIDTH = 800;
const PAD = { x: 34, y: 24 };
const TILT = -0.035;
const EXIT = 0.16;
const LINE_GAP = 1.14;
const INK = '#14111c';

export function drawHook(ctx: Ctx, timeline: Timeline, t: number): void {
  const hook = timeline.hook;
  if (!hook || t >= hook.until + EXIT) return;
  const exit = t > hook.until ? ease.inCubic(clamp((t - hook.until) / EXIT)) : 0;
  // Alive without moving away: a slow breathing scale.
  const breathe = 1 + Math.sin(t * 3.2) * 0.012;
  const scale = breathe * (1 - exit);
  if (scale <= 0.01) return;

  const { size, lines } = fitText(ctx, hook.text, {
    weight: 900,
    max: SIZE.max,
    min: SIZE.min,
    maxWidth: MAX_WIDTH,
    maxLines: 3,
  });
  ctx.font = font(900, size);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const lineHeight = size * LINE_GAP;
  const boxW = widest + PAD.x * 2;
  const boxH = lines.length * lineHeight + PAD.y * 2;
  const cx = TOP_BAND.center;
  const top = TOP_BAND.top + 20;

  ctx.save();
  ctx.translate(cx, top + boxH / 2);
  ctx.rotate(TILT);
  ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowOffsetY = 10;
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 26);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.fillText(line, 0, -boxH / 2 + PAD.y + lineHeight * (i + 0.5));
  });
  ctx.restore();
}
