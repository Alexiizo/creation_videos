// Inserts: what the voice talks about, SHOWN (a card, the app on a phone, a list revealed item by item as it is said,
// a number counting up with its source, a conversation, a real comment, a comparison, the call to action).

import type { Overlay } from '../../shared/schemas/video';
import { inkOn, shade } from '../core/color';
import { clamp, ease, TAU } from '../core/math';
import { FRAME, SAFE } from '../frame';
import type { TimedLine } from '../timeline/types';
import { type Box, CUTAWAY_BOX, INSERT, overlayLayout, TOP_BOX } from './layout';
import { fitText, font } from './text';

type Ctx = CanvasRenderingContext2D;
type Palette = { brand: string; highlight: string };

export interface OverlayContext {
  palette: Palette;
  images: ReadonlyMap<string, CanvasImageSource>;
}

const INK = '#14111c';
const PAPER = '#ffffff';
const MUTED = '#6b6478';
const GOOD = '#22b573';
const BAD = '#ff4d5e';
const ENTER = 0.2;
const LEAVE = 0.14;
const REVEAL = 0.22;
const RADIUS = 34;
const TONES: Record<'brand' | 'light' | 'dark' | 'alert', (p: Palette) => string> = {
  brand: (p) => p.brand,
  light: () => PAPER,
  dark: () => '#17141f',
  alert: () => BAD,
};

/** 0 → 1 → 0: the insert pops in at the line's start and leaves when the next line begins. */
export function overlayPresence(line: TimedLine, t: number): number {
  const enter = ease.outBack(clamp((t - (line.start - 0.05)) / ENTER), 1.3);
  const leave = 1 - ease.inCubic(clamp((t - (line.next - LEAVE)) / LEAVE));
  return Math.min(enter, leave);
}

function card(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, RADIUS);
  ctx.fill();
  ctx.restore();
}

function revealAt(line: TimedLine, index: number, count: number): number {
  return line.overlayReveals[index] ?? line.start + ((line.end - line.start) * index) / Math.max(1, count);
}

function itemPop(t: number, at: number): number {
  return ease.outBack(clamp((t - at) / REVEAL), 1.6);
}

function drawCard(ctx: Ctx, o: Extract<Overlay, { kind: 'card' }>, box: Box, oc: OverlayContext, tilt: number): void {
  const fill = TONES[o.tone](oc.palette);
  const ink = inkOn(fill);
  const inner = box.width - INSERT.card.sidePadding;
  const { size, lines } = fitText(ctx, o.text, {
    weight: 900,
    max: INSERT.card.maxSize,
    min: 40,
    maxWidth: inner,
    maxLines: 4,
  });
  const lineHeight = size * INSERT.card.lineGap;
  const h = lines.length * lineHeight + INSERT.card.padding;
  const cx = box.x + box.width / 2;
  const cy = box.y + Math.min(box.height, h) / 2 + 10;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  card(ctx, -box.width / 2 + 30, -h / 2, box.width - 60, h, fill);
  ctx.fillStyle = ink;
  ctx.font = font(900, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => {
    ctx.fillText(l, 0, -h / 2 + 40 + lineHeight * (i + 0.5));
  });
  ctx.restore();
}

function drawImageFit(
  ctx: Ctx,
  image: CanvasImageSource | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (!image) {
    ctx.fillStyle = '#e9e5f0';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = MUTED;
    ctx.font = font(800, 30);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('image manquante', x + w / 2, y + h / 2);
    return;
  }
  const iw = 'width' in image ? Number(image.width) : w;
  const ih = 'height' in image ? Number(image.height) : h;
  const scale = Math.max(w / iw, h / ih);
  ctx.drawImage(image, x + (w - iw * scale) / 2, y, iw * scale, ih * scale);
}

function drawImageOverlay(ctx: Ctx, o: Extract<Overlay, { kind: 'image' }>, box: Box, oc: OverlayContext): void {
  const image = oc.images.get(o.src);
  const captionH = o.caption ? 80 : 0;
  const availH = box.height - captionH - 20;
  const cx = box.x + box.width / 2;
  let frameBottom: number;
  if (o.frame === 'phone') {
    const h = availH;
    const w = h * 0.48;
    const x = cx - w / 2;
    const y = box.y;
    card(ctx, x - 14, y - 14, w + 28, h + 28, '#17141f');
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 30);
    ctx.clip();
    drawImageFit(ctx, image, x, y, w, h);
    ctx.restore();
    ctx.fillStyle = '#17141f';
    ctx.beginPath();
    ctx.roundRect(cx - w * 0.15, y + 8, w * 0.3, 22, 11);
    ctx.fill();
    frameBottom = y + h + 14;
  } else {
    const w = box.width - 40;
    const h = Math.min(availH, w * 0.62);
    const x = cx - w / 2;
    const y = box.y;
    const bar = o.frame === 'browser' ? 46 : 0;
    card(ctx, x, y, w, h, PAPER);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, RADIUS);
    ctx.clip();
    if (bar > 0) {
      ctx.fillStyle = '#ece8f2';
      ctx.fillRect(x, y, w, bar);
      ['#ff5f57', '#febc2e', '#28c840'].forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + 30 + i * 26, y + bar / 2, 8, 0, TAU);
        ctx.fill();
      });
    }
    drawImageFit(ctx, image, x, y + bar, w, h - bar);
    ctx.restore();
    frameBottom = y + h;
  }
  if (o.caption) pill(ctx, o.caption, cx, frameBottom + 50, oc.palette.highlight, INK);
}

function pill(ctx: Ctx, text: string, cx: number, cy: number, fill: string, ink: string): void {
  ctx.font = font(900, 46);
  const w = ctx.measureText(text).width + 64;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - 38, w, 76, 38);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 2);
  ctx.restore();
}

function mark(
  ctx: Ctx,
  kind: 'check' | 'cross' | 'dot' | 'number',
  n: number,
  x: number,
  y: number,
  r: number,
  palette: Palette,
): void {
  const fill = kind === 'check' ? GOOD : kind === 'cross' ? BAD : palette.brand;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, kind === 'dot' ? r * 0.45 : r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = r * 0.28;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (kind === 'check') {
    ctx.moveTo(x - r * 0.45, y + r * 0.02);
    ctx.lineTo(x - r * 0.1, y + r * 0.38);
    ctx.lineTo(x + r * 0.5, y - r * 0.35);
    ctx.stroke();
  } else if (kind === 'cross') {
    ctx.moveTo(x - r * 0.38, y - r * 0.38);
    ctx.lineTo(x + r * 0.38, y + r * 0.38);
    ctx.moveTo(x + r * 0.38, y - r * 0.38);
    ctx.lineTo(x - r * 0.38, y + r * 0.38);
    ctx.stroke();
  } else if (kind === 'number') {
    ctx.fillStyle = inkOn(fill);
    ctx.font = font(900, r * 1.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), x, y + r * 0.06);
  }
}

function drawList(
  ctx: Ctx,
  o: Extract<Overlay, { kind: 'list' }>,
  line: TimedLine,
  box: Box,
  oc: OverlayContext,
  t: number,
): void {
  const titleH = o.title ? INSERT.list.title : 0;
  const rowH = Math.min(INSERT.list.maxRow, (box.height - titleH - INSERT.list.padding) / o.items.length);
  const size = rowH * 0.5;
  // The card grows as items are said: never an empty box waiting for its content.
  const shown = o.items.reduce((sum, _, i) => sum + clamp((t - revealAt(line, i, o.items.length)) / REVEAL), 0);
  const h = titleH + rowH * Math.max(shown, o.title ? 0 : 1) + INSERT.list.padding;
  const x = box.x + 20;
  const w = box.width - 40;
  card(ctx, x, box.y, w, h, PAPER);
  if (o.title) {
    ctx.fillStyle = INK;
    ctx.font = font(900, 56);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(o.title, x + 40, box.y + 66, w - 80);
  }
  o.items.forEach((item, i) => {
    const pop = itemPop(t, revealAt(line, i, o.items.length));
    if (pop <= 0) return;
    const cy = box.y + titleH + 20 + rowH * (i + 0.5);
    ctx.save();
    ctx.globalAlpha = clamp(pop);
    ctx.translate(x + 70, cy);
    ctx.scale(pop, pop);
    mark(ctx, item.mark, i + 1, 0, 0, size * 0.62, oc.palette);
    ctx.fillStyle = INK;
    ctx.font = font(800, size);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.text, size * 1.0, 2, w - 140);
    ctx.restore();
  });
}

const NUMBER = /^([^\d]*)(\d+(?:[.,]\d+)?)(.*)$/;
const COUNT_UP = 0.7;

/** "73 %" counts up from 0 as it appears: motion that keeps the eye. Non-numeric values show as they are. */
function countUp(value: string, progress: number): string {
  const m = NUMBER.exec(value);
  if (!m) return value;
  const [, prefix = '', digits = '', suffix = ''] = m;
  const comma = digits.includes(',');
  const target = Number(digits.replace(',', '.'));
  const decimals = digits.split(/[.,]/)[1]?.length ?? 0;
  const shown = (target * ease.outCubic(clamp(progress))).toFixed(decimals);
  return `${prefix}${comma ? shown.replace('.', ',') : shown}${suffix}`;
}

function drawStat(
  ctx: Ctx,
  o: Extract<Overlay, { kind: 'stat' }>,
  line: TimedLine,
  box: Box,
  oc: OverlayContext,
  t: number,
): void {
  const x = box.x + 20;
  const w = box.width - 40;
  const label = fitText(ctx, o.label, { weight: 800, max: 46, min: 32, maxWidth: w - 80, maxLines: 2 });
  const h = 200 + label.lines.length * label.size * 1.15 + 70;
  card(ctx, x, box.y, w, h, PAPER);
  const cx = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = oc.palette.brand;
  ctx.font = font(900, 150);
  ctx.fillText(countUp(o.value, (t - line.start) / COUNT_UP), cx, box.y + 120, w - 60);
  ctx.fillStyle = INK;
  ctx.font = font(800, label.size);
  label.lines.forEach((l, i) => {
    ctx.fillText(l, cx, box.y + 230 + i * label.size * 1.15);
  });
  ctx.fillStyle = MUTED;
  ctx.font = font(600, 26);
  ctx.fillText(`Source : ${o.source}`, cx, box.y + h - 34, w - 60);
}

function drawChat(
  ctx: Ctx,
  o: Extract<Overlay, { kind: 'chat' }>,
  line: TimedLine,
  box: Box,
  oc: OverlayContext,
  t: number,
): void {
  const x = box.x + 20;
  const w = box.width - 40;
  const header = o.title ? INSERT.chat.header : 0;
  const size = INSERT.chat.font;
  const lineH = size * 1.2;
  const shown = o.messages.filter((_, i) => t >= revealAt(line, i, o.messages.length));
  // When the conversation is longer than the card, the oldest bubbles scroll out of view.
  const layouts = shown.map((m) => {
    ctx.font = font(800, size);
    const text = fitText(ctx, m.text, { weight: 800, max: size, min: size, maxWidth: w * 0.62, maxLines: 4 });
    const width = Math.max(...text.lines.map((l) => ctx.measureText(l).width)) + 48;
    return { m, lines: text.lines, width, height: text.lines.length * lineH + 32 };
  });
  const total = layouts.reduce((sum, l) => sum + l.height + 16, 0);
  const h = Math.min(box.height, header + Math.max(total, lineH + 32) + 40);
  card(ctx, x, box.y, w, h, '#f4f2f8');
  if (o.title) {
    ctx.fillStyle = INK;
    ctx.font = font(900, 46);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(o.title, x + w / 2, box.y + 50);
  }
  let y = box.y + header + 24 - Math.max(0, total - (box.height - header - 40));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, box.y + header, w, h - header);
  ctx.clip();
  layouts.forEach((l) => {
    const at = revealAt(line, o.messages.indexOf(l.m), o.messages.length);
    const pop = itemPop(t, at);
    const me = l.m.from === 'me';
    const bx = me ? x + w - 24 - l.width : x + 24;
    ctx.save();
    ctx.translate(me ? bx + l.width : bx, y + l.height);
    ctx.scale(pop, pop);
    ctx.translate(-(me ? bx + l.width : bx), -(y + l.height));
    ctx.fillStyle = me ? oc.palette.brand : PAPER;
    ctx.beginPath();
    ctx.roundRect(bx, y, l.width, l.height, 28);
    ctx.fill();
    ctx.fillStyle = me ? inkOn(oc.palette.brand) : INK;
    ctx.font = font(800, size);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    l.lines.forEach((text, k) => {
      ctx.fillText(text, bx + 24, y + 16 + lineH * (k + 0.5));
    });
    ctx.restore();
    y += l.height + 16;
  });
  ctx.restore();
}

function drawComment(ctx: Ctx, o: Extract<Overlay, { kind: 'comment' }>, box: Box, oc: OverlayContext): void {
  const w = Math.min(box.width - 80, 760);
  const text = fitText(ctx, o.text, { weight: 800, max: 44, min: 32, maxWidth: w - 64, maxLines: 4 });
  const h = 96 + text.lines.length * text.size * 1.18 + 30;
  const x = box.x + 30;
  const y = box.y;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-0.025);
  ctx.translate(-(x + w / 2), -(y + h / 2));
  card(ctx, x, y, w, h, PAPER);
  ctx.fillStyle = oc.palette.brand;
  ctx.beginPath();
  ctx.arc(x + 54, y + 52, 24, 0, TAU);
  ctx.fill();
  ctx.fillStyle = MUTED;
  ctx.font = font(800, 30);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Réponse au commentaire de ${o.author}`, x + 92, y + 52, w - 120);
  ctx.fillStyle = INK;
  ctx.font = font(800, text.size);
  text.lines.forEach((l, i) => {
    ctx.fillText(l, x + 32, y + 110 + i * text.size * 1.18);
  });
  ctx.restore();
}

function drawVersus(
  ctx: Ctx,
  o: Extract<Overlay, { kind: 'versus' }>,
  line: TimedLine,
  box: Box,
  oc: OverlayContext,
  t: number,
): void {
  const gap = 24;
  const colW = (box.width - 40 - gap) / 2;
  const rows = Math.max(o.left.items.length, o.right.items.length);
  const rowH = INSERT.versus.row;
  const h = INSERT.versus.header + rows * rowH + INSERT.versus.padding;
  const sides = [
    { side: o.left, x: box.x + 20, fill: '#2b2738', accent: BAD, kind: 'cross' as const },
    { side: o.right, x: box.x + 20 + colW + gap, fill: oc.palette.brand, accent: GOOD, kind: 'check' as const },
  ];
  sides.forEach(({ side, x, fill, accent, kind }, s) => {
    card(ctx, x, box.y, colW, h, fill);
    const ink = inkOn(fill);
    ctx.fillStyle = ink;
    ctx.font = font(900, 54);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(
      900,
      fitText(ctx, side.title, { weight: 900, max: 54, min: 34, maxWidth: colW - 110, maxLines: 1 }).size,
    );
    ctx.fillText(side.title, x + colW / 2 + (s === 0 ? -20 : 20), box.y + 66, colW - 110);
    side.items.forEach((item, i) => {
      const pop = itemPop(t, line.start + 0.25 + (i * 2 + s) * 0.18);
      if (pop <= 0) return;
      const cy = box.y + 160 + i * rowH;
      ctx.save();
      ctx.globalAlpha = clamp(pop);
      mark(ctx, kind, i + 1, x + 44, cy, 24, { brand: accent, highlight: accent });
      ctx.fillStyle = ink;
      ctx.font = font(800, 42);
      ctx.textAlign = 'left';
      ctx.fillText(item, x + 82, cy + 1, colW - 100);
      ctx.restore();
    });
  });
  // The "VS" badge between the columns.
  const vx = box.x + 20 + colW + gap / 2;
  ctx.fillStyle = oc.palette.highlight;
  ctx.beginPath();
  ctx.arc(vx, box.y + 66, 46, 0, TAU);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = font(900, 40);
  ctx.textAlign = 'center';
  ctx.fillText('VS', vx, box.y + 68);
}

function drawCta(
  ctx: Ctx,
  o: Extract<Overlay, { kind: 'cta' }>,
  line: TimedLine,
  box: Box,
  oc: OverlayContext,
  t: number,
): void {
  const x = box.x + 20;
  const w = box.width - 40;
  const h = INSERT.cta.height;
  card(ctx, x, box.y, w, h, PAPER);
  const logo = o.logo ? oc.images.get(o.logo) : undefined;
  const ls = 150;
  const lx = x + 40;
  const ly = box.y + 40;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(lx, ly, ls, ls, 32);
  ctx.clip();
  if (logo) {
    ctx.drawImage(logo, lx, ly, ls, ls);
  } else {
    ctx.fillStyle = oc.palette.brand;
    ctx.fillRect(lx, ly, ls, ls);
    ctx.fillStyle = inkOn(oc.palette.brand);
    ctx.font = font(900, 80);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(o.appName.slice(0, 1).toUpperCase(), lx + ls / 2, ly + ls / 2 + 4);
  }
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = font(900, 80);
  ctx.fillText(o.appName, lx + ls + 32, ly + 50, w - ls - 110);
  ctx.fillStyle = MUTED;
  ctx.font = font(800, 42);
  ctx.fillText(o.text, lx + ls + 32, ly + 122, w - ls - 110);
  const bounce = 1 + Math.sin((t - line.start) * 7) * 0.04;
  ctx.save();
  ctx.translate(x + w / 2, box.y + h - 64);
  ctx.scale(bounce, bounce);
  pill(ctx, 'Lien en bio ↗', 0, 0, oc.palette.highlight, INK);
  ctx.restore();
  // An arrow towards the profile picture in the button column: where the bio link is.
  const pulse = (Math.sin((t - line.start) * 6) + 1) / 2;
  const ax = SAFE.buttons.x - 40 + pulse * 18;
  const ay = SAFE.buttons.y0 + 40;
  ctx.save();
  ctx.strokeStyle = oc.palette.highlight;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.72, box.y + h + 10);
  ctx.quadraticCurveTo(ax - 120, ay - 10, ax, ay);
  ctx.moveTo(ax - 44, ay - 30);
  ctx.lineTo(ax, ay);
  ctx.lineTo(ax - 50, ay + 22);
  ctx.stroke();
  ctx.restore();
}

/** Draws the line's insert, if any, with its entrance and exit. */
export function drawOverlay(ctx: Ctx, line: TimedLine, t: number, oc: OverlayContext): void {
  const o = line.overlay;
  if (!o) return;
  const presence = overlayPresence(line, t);
  if (presence <= 0.001) return;
  const box = overlayLayout(o) === 'cutaway' ? CUTAWAY_BOX : TOP_BOX;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  ctx.save();
  ctx.globalAlpha = clamp(presence);
  ctx.translate(cx, cy);
  ctx.scale(presence, presence);
  ctx.translate(-cx, -cy);
  const tilt = line.index % 2 === 0 ? -0.02 : 0.02;
  switch (o.kind) {
    case 'card':
      drawCard(ctx, o, box, oc, tilt);
      break;
    case 'image':
      drawImageOverlay(ctx, o, box, oc);
      break;
    case 'list':
      drawList(ctx, o, line, box, oc, t);
      break;
    case 'stat':
      drawStat(ctx, o, line, box, oc, t);
      break;
    case 'chat':
      drawChat(ctx, o, line, box, oc, t);
      break;
    case 'comment':
      drawComment(ctx, o, box, oc);
      break;
    case 'versus':
      drawVersus(ctx, o, line, box, oc, t);
      break;
    case 'cta':
      drawCta(ctx, o, line, box, oc, t);
      break;
  }
  ctx.restore();
}

/** Darkens the room behind a cutaway insert so it reads as a separate screen. */
export function drawCutawayBackdrop(ctx: Ctx, amount: number, palette: Palette): void {
  if (amount <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(amount);
  const g = ctx.createLinearGradient(0, 0, 0, FRAME.height);
  g.addColorStop(0, shade(palette.brand, -0.55));
  g.addColorStop(1, shade(palette.brand, -0.75));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FRAME.width, FRAME.height);
  ctx.restore();
}
