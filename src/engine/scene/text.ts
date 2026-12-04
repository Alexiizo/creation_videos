// Text layout helpers shared by captions, hook and inserts: measuring, wrapping, fitting a font size to a width.

import { FONT } from '../fonts';

type Ctx = CanvasRenderingContext2D;

export function font(weight: number, size: number, family: string = FONT.display): string {
  return `${weight} ${Math.round(size)}px ${family}`;
}

/** Splits text into lines no wider than `maxWidth` (words never cut). */
export function wrapText(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * The largest font size (from `max` down to `min`) at which `text` fits in `maxWidth` on at most `maxLines` lines.
 * Returns the size and the lines; at `min` the text may still overflow (the caller's checks catch it).
 */
export function fitText(
  ctx: Ctx,
  text: string,
  options: { weight: number; max: number; min: number; maxWidth: number; maxLines: number; family?: string },
): { size: number; lines: string[] } {
  const step = 2;
  for (let size = options.max; size >= options.min; size -= step) {
    ctx.font = font(options.weight, size, options.family);
    const lines = wrapText(ctx, text, options.maxWidth);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= options.maxLines && widest <= options.maxWidth) return { size, lines };
  }
  ctx.font = font(options.weight, options.min, options.family);
  return { size: options.min, lines: wrapText(ctx, text, options.maxWidth) };
}

/** Text with a thick outline under the fill (the viral caption look): readable on any background. */
export function outlinedText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  fill: string,
  outline: string,
  outlineWidth: number,
): void {
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = outlineWidth;
  ctx.strokeStyle = outline;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
