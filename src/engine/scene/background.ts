// The room behind the mascot, painted from parameters (never a stock image), then blurred like a real camera's depth of
// field so the face pops. Painted once per video into a cache; each frame only draws the cached image with parallax.

import type { Background, Video } from '../../shared/schemas/video';
import { mix, shade, withAlpha } from '../core/color';
import { prng, TAU } from '../core/math';
import { FRAME } from '../frame';
import type { Camera } from './camera';

type Time = 'day' | 'evening' | 'night';
type Preset = 'bedroom' | 'office' | 'studio-desk';
type Palette = Video['palette'];

/** The cache is painted at half resolution: it is blurred anyway, and four times cheaper. */
const CACHE_SCALE = 0.5;
/** Painted larger than the frame so parallax and shakes never reveal an edge. */
const OVERSCAN = 1.08;
const BLUR_PX = 7;

interface Mood {
  wallTop: string;
  wallBottom: string;
  lamp: string;
  skyTop: string;
  skyBottom: string;
  /** 0 = bright day, 1 = dark night: how much the light sources glow. */
  glow: number;
}

const MOODS: Record<Time, Mood> = {
  day: { wallTop: '#f5ecdf', wallBottom: '#e2d2bc', lamp: '#fff3d6', skyTop: '#8fcbff', skyBottom: '#dff2ff', glow: 0 },
  evening: {
    wallTop: '#f1cda5',
    wallBottom: '#b98262',
    lamp: '#ffc77a',
    skyTop: '#ff8f5e',
    skyBottom: '#ffd59a',
    glow: 0.55,
  },
  night: {
    wallTop: '#302c52',
    wallBottom: '#191730',
    lamp: '#ffbf66',
    skyTop: '#0c1131',
    skyBottom: '#28306a',
    glow: 1,
  },
};

type Ctx = CanvasRenderingContext2D;

function glowSpot(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function wall(ctx: Ctx, top: string, bottom: string): void {
  const g = ctx.createLinearGradient(0, 0, 0, FRAME.height);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(-200, -200, FRAME.width + 400, FRAME.height + 400);
}

function window_(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  mood: Mood,
  time: Time,
  blinds: boolean,
  rand: () => number,
): void {
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, mood.skyTop);
  sky.addColorStop(1, mood.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  if (time === 'night') {
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(x + w * 0.7, y + h * 0.25, w * 0.09, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 14; i++) {
      ctx.globalAlpha = 0.5 + rand() * 0.5;
      ctx.fillRect(x + rand() * w, y + rand() * h * 0.7, 4, 4);
    }
    ctx.globalAlpha = 1;
  } else {
    // Distant buildings or hills: a darker band at the bottom of the window.
    ctx.fillStyle = withAlpha(shade(mood.skyTop, -0.45), 0.45);
    for (let i = 0; i < 5; i++) {
      const bw = w / 5;
      const bh = h * (0.15 + rand() * 0.25);
      ctx.fillRect(x + i * bw, y + h - bh, bw - 6, bh);
    }
  }
  if (blinds) {
    ctx.fillStyle = withAlpha('#f4f1ea', 0.85);
    for (let yy = y + 18; yy < y + h; yy += 46) ctx.fillRect(x, yy, w, 20);
  }
  ctx.strokeStyle = '#fbf7f0';
  ctx.lineWidth = 26;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h * 0.45);
  ctx.lineTo(x + w, y + h * 0.45);
  ctx.stroke();
}

function shelf(ctx: Ctx, x: number, y: number, w: number, palette: Palette, rand: () => number): void {
  ctx.fillStyle = '#8a5a3c';
  ctx.fillRect(x, y, w, 22);
  let cx = x + 16;
  const colors = [palette.brand, palette.highlight, '#e86a5c', '#3aa58b', '#f2efe6', '#2f3b66'];
  while (cx < x + w * 0.62) {
    const bw = 26 + rand() * 22;
    const bh = 90 + rand() * 70;
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)] ?? palette.brand;
    ctx.fillRect(cx, y - bh, bw, bh);
    cx += bw + 4;
  }
  plant(ctx, x + w * 0.82, y, 70, rand);
}

function plant(ctx: Ctx, x: number, y: number, size: number, rand: () => number): void {
  ctx.fillStyle = '#c8714b';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.5, y - size * 0.8);
  ctx.lineTo(x + size * 0.5, y - size * 0.8);
  ctx.lineTo(x + size * 0.38, y);
  ctx.lineTo(x - size * 0.38, y);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.38 + (rand() - 0.5) * 0.2;
    const len = size * (1.0 + rand() * 0.7);
    ctx.fillStyle = i % 2 === 0 ? '#3f9d5d' : '#2f7d4a';
    ctx.beginPath();
    ctx.ellipse(
      x + Math.cos(a) * len * 0.5,
      y - size * 0.8 + Math.sin(a) * len * 0.5,
      len * 0.5,
      size * 0.2,
      a,
      0,
      TAU,
    );
    ctx.fill();
  }
}

function poster(ctx: Ctx, x: number, y: number, w: number, h: number, palette: Palette): void {
  ctx.fillStyle = '#fbf7f0';
  ctx.fillRect(x - 12, y - 12, w + 24, h + 24);
  ctx.fillStyle = palette.brand;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = palette.highlight;
  ctx.beginPath();
  ctx.arc(x + w * 0.35, y + h * 0.4, w * 0.25, 0, TAU);
  ctx.fill();
  ctx.fillStyle = withAlpha('#ffffff', 0.85);
  ctx.fillRect(x + w * 0.15, y + h * 0.75, w * 0.7, h * 0.07);
}

function fairyLights(ctx: Ctx, mood: Mood, rand: () => number): void {
  ctx.strokeStyle = withAlpha('#3b2b22', 0.5);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-40, 300);
  ctx.quadraticCurveTo(FRAME.width / 2, 470, FRAME.width + 40, 280);
  ctx.stroke();
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = (1 - t) ** 2 * -40 + 2 * (1 - t) * t * (FRAME.width / 2) + t ** 2 * (FRAME.width + 40);
    const y = (1 - t) ** 2 * 300 + 2 * (1 - t) * t * 470 + t ** 2 * 280;
    glowSpot(ctx, x, y + 16, 46 + rand() * 14, mood.lamp, 0.5 + mood.glow * 0.4);
    ctx.fillStyle = '#fff1c9';
    ctx.beginPath();
    ctx.arc(x, y + 16, 9, 0, TAU);
    ctx.fill();
  }
}

function bokeh(ctx: Ctx, count: number, colors: readonly string[], alpha: number, rand: () => number): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * FRAME.width;
    const y = 180 + rand() * FRAME.height * 0.75;
    const r = 30 + rand() * 70;
    glowSpot(ctx, x, y, r, colors[i % colors.length] ?? '#ffffff', alpha * (0.4 + rand() * 0.6));
  }
}

function paintBedroom(ctx: Ctx, mood: Mood, time: Time, palette: Palette, rand: () => number): void {
  wall(ctx, mood.wallTop, mood.wallBottom);
  window_(ctx, -60, 360, 400, 560, mood, time, false, rand);
  glowSpot(ctx, 140, 640, 520, mood.skyBottom, 0.35 * (1 - mood.glow * 0.6));
  poster(ctx, 800, 300, 200, 270, palette);
  shelf(ctx, 700, 1000, 420, palette, rand);
  if (mood.glow > 0.2) fairyLights(ctx, mood, rand);
  glowSpot(ctx, 120, 1300, 420, mood.lamp, 0.25 + mood.glow * 0.45);
  bokeh(ctx, 10, [mood.lamp, palette.highlight], mood.glow * 0.35, rand);
}

function paintOffice(ctx: Ctx, mood: Mood, time: Time, palette: Palette, rand: () => number): void {
  const cool =
    time === 'night'
      ? mood
      : { ...mood, wallTop: mix(mood.wallTop, '#dfe7ef', 0.7), wallBottom: mix(mood.wallBottom, '#b9c6d3', 0.7) };
  wall(ctx, cool.wallTop, cool.wallBottom);
  window_(ctx, 620, 280, 520, 640, mood, time, true, rand);
  plant(ctx, 120, 1250, 170, rand);
  ctx.fillStyle = shade(cool.wallBottom, -0.3);
  ctx.fillRect(-40, 980, 300, 26);
  shelf(ctx, -40, 980, 300, palette, rand);
  glowSpot(ctx, 900, 600, 600, mood.skyBottom, 0.3 * (1 - mood.glow * 0.5));
  bokeh(ctx, 6, [mood.lamp], mood.glow * 0.3, rand);
}

function paintStudio(ctx: Ctx, mood: Mood, palette: Palette, rand: () => number): void {
  wall(ctx, mix('#24203f', mood.wallTop, 0.12), '#120f22');
  // Acoustic panels.
  ctx.fillStyle = withAlpha('#ffffff', 0.05);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.roundRect(60 + c * 130, 420 + r * 130, 112, 112, 16);
      ctx.fill();
    }
  }
  // LED strip along the wall: the brand color, the studio's signature.
  const led = ctx.createLinearGradient(0, 180, 0, 420);
  led.addColorStop(0, withAlpha(palette.brand, 0.85));
  led.addColorStop(1, withAlpha(palette.brand, 0));
  ctx.fillStyle = led;
  ctx.fillRect(-100, 180, FRAME.width + 200, 240);
  // Neon sign.
  ctx.strokeStyle = palette.highlight;
  ctx.lineWidth = 12;
  glowSpot(ctx, 860, 560, 260, palette.highlight, 0.35);
  ctx.beginPath();
  ctx.roundRect(740, 470, 250, 170, 60);
  ctx.stroke();
  shelf(ctx, 680, 1080, 420, palette, rand);
  bokeh(ctx, 12, [palette.brand, palette.highlight, '#ff6fae'], 0.4, rand);
}

function paintRoom(ctx: Ctx, preset: Preset, time: Time, palette: Palette, seed: number): void {
  const mood = MOODS[time];
  const rand = prng(seed);
  switch (preset) {
    case 'bedroom':
      paintBedroom(ctx, mood, time, palette, rand);
      return;
    case 'office':
      paintOffice(ctx, mood, time, palette, rand);
      return;
    case 'studio-desk':
      paintStudio(ctx, mood, palette, rand);
      return;
  }
}

function paintGradient(ctx: Ctx, from: string, to: string): void {
  wall(ctx, from, to);
  glowSpot(ctx, FRAME.width * 0.5, FRAME.height * 0.38, 700, '#ffffff', 0.16);
}

function paintImage(ctx: Ctx, image: CanvasImageSource | undefined): void {
  if (!image) {
    wall(ctx, '#3a3550', '#1d1a2c');
    return;
  }
  const w = 'width' in image ? Number(image.width) : FRAME.width;
  const h = 'height' in image ? Number(image.height) : FRAME.height;
  const scale = Math.max(FRAME.width / w, FRAME.height / h);
  ctx.drawImage(image, (FRAME.width - w * scale) / 2, (FRAME.height - h * scale) / 2, w * scale, h * scale);
}

/** Paints the background once (sharp, then blurred) at half resolution with overscan. */
export function paintBackground(
  background: Background,
  palette: Palette,
  seed: number,
  image?: CanvasImageSource,
): HTMLCanvasElement {
  const width = Math.round(FRAME.width * OVERSCAN * CACHE_SCALE);
  const height = Math.round(FRAME.height * OVERSCAN * CACHE_SCALE);
  const sharp = document.createElement('canvas');
  sharp.width = width;
  sharp.height = height;
  const ctx = sharp.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.scale(CACHE_SCALE, CACHE_SCALE);
  ctx.translate((FRAME.width * (OVERSCAN - 1)) / 2, (FRAME.height * (OVERSCAN - 1)) / 2);
  if (background.kind === 'room') paintRoom(ctx, background.preset, background.time, palette, seed);
  else if (background.kind === 'gradient') paintGradient(ctx, background.from, background.to);
  else paintImage(ctx, image);

  const blurred = document.createElement('canvas');
  blurred.width = width;
  blurred.height = height;
  const out = blurred.getContext('2d');
  if (!out) throw new Error('Canvas 2D unavailable');
  out.filter = `blur(${BLUR_PX}px)`;
  out.drawImage(sharp, 0, 0);
  out.filter = 'none';
  return blurred;
}

/** Draws the cached background for this frame, with the camera's parallax. */
export function drawBackground(ctx: Ctx, cache: CanvasImageSource, camera: Camera): void {
  const w = FRAME.width * OVERSCAN * camera.backgroundScale;
  const h = FRAME.height * OVERSCAN * camera.backgroundScale;
  ctx.drawImage(cache, (FRAME.width - w) / 2 + camera.backgroundX, (FRAME.height - h) / 2 + camera.backgroundY, w, h);
}

/** A soft key light on the wall behind the head: separates the mascot from the room. */
export function drawHalo(ctx: Ctx, x: number, y: number, radius: number): void {
  glowSpot(ctx, x, y, radius, '#fff4e2', 0.28);
}
