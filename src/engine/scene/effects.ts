// Frame-level effects: emoji pops next to the head, the impact flash on shocks, the vignette.

import { HEAD_R } from '../character/rig';
import { clamp, ease, hashString } from '../core/math';
import { FONT } from '../fonts';
import { FRAME } from '../frame';
import type { Timeline } from '../timeline/types';
import type { Camera } from './camera';

type Ctx = CanvasRenderingContext2D;

const EMOJI = { size: 130, life: 1.25, rise: 90, popIn: 0.2, fadeOut: 0.3, offsetX: 1.35, offsetY: -0.75 };
const FLASH = { minStrength: 0.8, duration: 0.12, alpha: 0.32 };
const VIGNETTE_ALPHA = 0.32;

export function drawEmojis(ctx: Ctx, timeline: Timeline, t: number, camera: Camera): void {
  for (const pop of timeline.emojis) {
    const age = t - pop.at;
    if (age < 0 || age > EMOJI.life) continue;
    // Alternate sides, stable per video: never covers the face.
    const side = hashString(`${timeline.seed}:${pop.at}`) % 2 === 0 ? 1 : -1;
    const x = camera.x + side * EMOJI.offsetX * HEAD_R * camera.scale;
    const y = camera.y + EMOJI.offsetY * HEAD_R * camera.scale - ease.outCubic(age / EMOJI.life) * EMOJI.rise;
    const scale = ease.outBack(clamp(age / EMOJI.popIn), 2.2);
    const alpha = 1 - clamp((age - (EMOJI.life - EMOJI.fadeOut)) / EMOJI.fadeOut);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(side * 0.18 * (1 - scale * 0.5));
    ctx.scale(scale, scale);
    ctx.font = `${EMOJI.size}px ${FONT.emoji}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pop.emoji, 0, 0);
    ctx.restore();
  }
}

export function drawFlash(ctx: Ctx, timeline: Timeline, t: number): void {
  let alpha = 0;
  for (const s of timeline.shakes) {
    if (s.strength < FLASH.minStrength) continue;
    const age = t - s.at;
    if (age >= 0 && age < FLASH.duration) alpha = Math.max(alpha, FLASH.alpha * (1 - age / FLASH.duration));
  }
  if (alpha <= 0) return;
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.fillRect(0, 0, FRAME.width, FRAME.height);
}

let vignette: { canvas: HTMLCanvasElement } | undefined;

/** Darker corners pull the eye to the centre. Painted once. */
export function drawVignette(ctx: Ctx): void {
  if (!vignette) {
    const canvas = document.createElement('canvas');
    canvas.width = FRAME.width / 4;
    canvas.height = FRAME.height / 4;
    const v = canvas.getContext('2d');
    if (!v) throw new Error('Canvas 2D unavailable');
    const g = v.createRadialGradient(
      canvas.width / 2,
      canvas.height * 0.45,
      canvas.width * 0.35,
      canvas.width / 2,
      canvas.height * 0.45,
      canvas.height * 0.75,
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${VIGNETTE_ALPHA})`);
    v.fillStyle = g;
    v.fillRect(0, 0, canvas.width, canvas.height);
    vignette = { canvas };
  }
  ctx.drawImage(vignette.canvas, 0, 0, FRAME.width, FRAME.height);
}
