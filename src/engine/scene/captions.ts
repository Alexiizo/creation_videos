// Word-by-word captions: a few words at a time, the spoken word lit in the highlight color with a small pop, in the
// column beside the TikTok buttons. Most people watch without sound: captions carry the video.

import { clamp, ease } from '../core/math';
import { CAPTION_COLUMN } from '../frame';
import type { CaptionPage, TimedWord, Timeline } from '../timeline/types';
import { font, outlinedText } from './text';

type Ctx = CanvasRenderingContext2D;

const SIZE = { max: 84, min: 54 };
const LINE_GAP = 1.12;
const SPACE = 0.36;
const OUTLINE = 0.2;
const POP = { duration: 0.12, from: 0.8 };
const ACTIVE_SCALE = 1.07;
const EMPHASIS_SCALE = 1.08;
const MAX_WIDTH = CAPTION_COLUMN.right - CAPTION_COLUMN.left;
const INK = '#14111c';
const BOX_PAD = 0.16;

interface Placed {
  word: TimedWord;
  text: string;
  x: number;
  y: number;
  width: number;
}

function pageAt(timeline: Timeline, t: number): CaptionPage | undefined {
  return timeline.pages.find((p) => t >= p.start && t < p.end);
}

/** Lays the page's words out in centred lines, shrinking the font until the widest line fits the column. */
function layout(ctx: Ctx, words: TimedWord[], uppercase: boolean): { size: number; placed: Placed[] } {
  const texts = words.map((w) => (uppercase ? w.display.toLocaleUpperCase('fr') : w.display));
  for (let size = SIZE.max; size >= SIZE.min; size -= 2) {
    ctx.font = font(900, size);
    const widths = texts.map((t) => ctx.measureText(t).width);
    const space = size * SPACE;
    const lines: number[][] = [];
    let current: number[] = [];
    let width = 0;
    widths.forEach((w, i) => {
      const next = current.length === 0 ? w : width + space + w;
      if (current.length > 0 && next > MAX_WIDTH) {
        lines.push(current);
        current = [i];
        width = w;
      } else {
        current.push(i);
        width = next;
      }
    });
    if (current.length > 0) lines.push(current);
    const fits = lines.length <= 2 && widths.every((w) => w <= MAX_WIDTH);
    if (!fits && size > SIZE.min) continue;
    const lineHeight = size * LINE_GAP;
    const top = CAPTION_COLUMN.y - ((lines.length - 1) * lineHeight) / 2;
    const placed: Placed[] = [];
    lines.forEach((line, row) => {
      const lineWidth = line.reduce((sum, i) => sum + (widths[i] ?? 0), 0) + space * (line.length - 1);
      let x = CAPTION_COLUMN.center - lineWidth / 2;
      for (const i of line) {
        const word = words[i];
        const w = widths[i] ?? 0;
        if (word) placed.push({ word, text: texts[i] ?? '', x: x + w / 2, y: top + row * lineHeight, width: w });
        x += w + space;
      }
    });
    return { size, placed };
  }
  return { size: SIZE.min, placed: [] };
}

function wordScale(word: TimedWord, t: number): number {
  const active = t >= word.start && t < word.end;
  if (!active) return word.emphasis ? EMPHASIS_SCALE : 1;
  const pop = ease.outBack(clamp((t - word.start) / 0.09));
  return (word.emphasis ? EMPHASIS_SCALE : 1) * (1 + (ACTIVE_SCALE - 1) * pop);
}

export function drawCaptions(ctx: Ctx, timeline: Timeline, t: number): void {
  const page = pageAt(timeline, t);
  if (!page) return;
  const words = page.words.map((i) => timeline.words[i]).filter((w): w is TimedWord => w !== undefined);
  if (words.length === 0) return;
  const { size, placed } = layout(ctx, words, timeline.captions.uppercase);
  const pop = POP.from + (1 - POP.from) * ease.outBack(clamp((t - page.start) / POP.duration));
  const { highlight, brand } = timeline.palette;
  ctx.save();
  ctx.translate(CAPTION_COLUMN.center, CAPTION_COLUMN.y);
  ctx.scale(pop, pop);
  ctx.translate(-CAPTION_COLUMN.center, -CAPTION_COLUMN.y);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of placed) {
    const active = t >= p.word.start && t < p.word.end;
    const scale = wordScale(p.word, t);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);
    ctx.font = font(900, size);
    if (timeline.captions.style === 'box' && active) {
      const pad = size * BOX_PAD;
      ctx.fillStyle = brand;
      ctx.beginPath();
      ctx.roundRect(-p.width / 2 - pad, -size * 0.62, p.width + pad * 2, size * 1.24, size * 0.22);
      ctx.fill();
      outlinedText(ctx, p.text, 0, 0, '#ffffff', INK, size * OUTLINE * 0.6);
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowOffsetY = size * 0.07;
      outlinedText(ctx, p.text, 0, 0, active ? highlight : '#ffffff', INK, size * OUTLINE);
    }
    ctx.restore();
  }
  ctx.restore();
}
