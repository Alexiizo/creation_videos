// Emotion signs around the head (manga grammar everyone reads instantly): sweat drop, anger mark, sparkles, ?, !,
// hearts, tears, shock lines, light bulb.

import { clamp, ease, TAU } from '../core/math';
import type { EffectState } from './pose';
import { type Colors, fillStroke, type Geometry } from './rig';

function sweat(ctx: CanvasRenderingContext2D, g: Geometry, e: EffectState, c: Colors, width: number): void {
  const R = g.R;
  const slide = (e.time * 0.12) % 0.25;
  const x = g.hw * 0.78 + g.fx * 0.3;
  const y = -0.35 * R + slide * R;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(e.amount, e.amount);
  ctx.beginPath();
  ctx.moveTo(0, -0.2 * R);
  ctx.bezierCurveTo(0.1 * R, -0.04 * R, 0.12 * R, 0.08 * R, 0, 0.12 * R);
  ctx.bezierCurveTo(-0.12 * R, 0.08 * R, -0.1 * R, -0.04 * R, 0, -0.2 * R);
  fillStroke(ctx, '#8fd3ff', c.ink, width * 0.8);
  ctx.beginPath();
  ctx.ellipse(-0.03 * R, 0.02 * R, 0.025 * R, 0.05 * R, 0.3, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

function anger(ctx: CanvasRenderingContext2D, g: Geometry, e: EffectState): void {
  const R = g.R;
  const pulse = 1 + Math.sin(e.time * 14) * 0.08;
  ctx.save();
  ctx.translate(-g.hw * 0.62 + g.fx * 0.3, -g.hh * 0.72);
  ctx.scale(e.amount * pulse, e.amount * pulse);
  ctx.strokeStyle = '#e8384f';
  ctx.lineWidth = 0.05 * R;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 4 + Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0.05 * R, -0.05 * R);
    ctx.quadraticCurveTo(0.06 * R, -0.16 * R, 0.17 * R, -0.16 * R);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.28;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
}

function sparkles(ctx: CanvasRenderingContext2D, g: Geometry, e: EffectState, c: Colors, width: number): void {
  const R = g.R;
  const spots = [
    [-1.25, -0.85, 0.16, 0],
    [1.2, -1.0, 0.2, 0.5],
    [1.35, -0.25, 0.12, 0.9],
    [-1.35, -0.1, 0.11, 1.3],
  ] as const;
  for (const [x, y, r, phase] of spots) {
    const tw = 0.6 + 0.4 * Math.sin(e.time * 7 + phase * 5);
    star(ctx, x * R, y * R, r * R * tw * e.amount);
    fillStroke(ctx, '#ffe066', c.ink, width * 0.7);
  }
}

function glyph(
  ctx: CanvasRenderingContext2D,
  g: Geometry,
  e: EffectState,
  text: string,
  color: string,
  c: Colors,
): void {
  const R = g.R;
  const k = ease.outBack(clamp(e.amount));
  const bob = Math.sin(e.time * 4) * 0.04 * R;
  ctx.save();
  ctx.translate(g.hw * 1.15, -g.hh * 0.95 + bob);
  ctx.rotate(0.18);
  ctx.scale(k, k);
  ctx.font = `900 ${Math.round(0.62 * R)}px "Inter Display", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.09 * R;
  ctx.strokeStyle = c.ink;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function hearts(ctx: CanvasRenderingContext2D, g: Geometry, e: EffectState, c: Colors, width: number): void {
  const R = g.R;
  for (let i = 0; i < 3; i++) {
    const p = (e.time * 0.5 + i / 3) % 1;
    const x = (i - 1) * 0.7 * R + Math.sin(p * TAU + i) * 0.1 * R;
    const y = -g.hh * 1.0 - p * 0.8 * R;
    const s = 0.13 * R * e.amount * (1 - p * 0.4);
    ctx.save();
    ctx.globalAlpha = clamp((1 - p) * 1.5) * e.amount;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.6, y - s * 1.4, x, y - s * 0.5);
    ctx.bezierCurveTo(x + s * 0.6, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9);
    fillStroke(ctx, '#ff5c8a', c.ink, width * 0.7);
    ctx.restore();
  }
}

function tears(ctx: CanvasRenderingContext2D, g: Geometry, e: EffectState): void {
  const R = g.R;
  for (const eye of g.eyes) {
    const p = (e.time * 0.9 + (eye.side > 0 ? 0.4 : 0)) % 1;
    const x = eye.x + eye.side * 0.12 * R;
    const y = eye.y + 0.2 * R + p * 0.5 * R;
    ctx.save();
    ctx.globalAlpha = e.amount * (1 - p * 0.6);
    ctx.beginPath();
    ctx.ellipse(x, y, 0.045 * R, 0.07 * R, 0, 0, TAU);
    ctx.fillStyle = '#7cc8ff';
    ctx.fill();
    ctx.restore();
  }
}

function shockLines(ctx: CanvasRenderingContext2D, g: Geometry, e: EffectState, c: Colors): void {
  const R = g.R;
  const flick = 0.85 + 0.15 * Math.sin(e.time * 30);
  ctx.strokeStyle = c.ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.045 * R;
  for (const dir of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      const a = -0.5 + i * 0.35;
      const r0 = 1.2 * R;
      const r1 = r0 + 0.3 * R * e.amount * flick;
      ctx.beginPath();
      ctx.moveTo(dir * Math.cos(a) * r0, -0.45 * R + Math.sin(a) * r0 * 0.7);
      ctx.lineTo(dir * Math.cos(a) * r1, -0.45 * R + Math.sin(a) * r1 * 0.7);
      ctx.stroke();
    }
  }
}

function idea(ctx: CanvasRenderingContext2D, g: Geometry, e: EffectState, c: Colors, width: number): void {
  const R = g.R;
  const k = ease.outBack(clamp(e.amount));
  ctx.save();
  ctx.translate(g.fx * 0.3, -g.hh - 0.62 * R);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.arc(0, 0, 0.27 * R, Math.PI * 0.8, Math.PI * 0.2);
  ctx.lineTo(0.12 * R, 0.33 * R);
  ctx.lineTo(-0.12 * R, 0.33 * R);
  ctx.closePath();
  fillStroke(ctx, '#ffe066', c.ink, width);
  ctx.beginPath();
  ctx.roundRect(-0.13 * R, 0.33 * R, 0.26 * R, 0.14 * R, 0.04 * R);
  fillStroke(ctx, '#b8b2c8', c.ink, width);
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 0.05 * R;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.05 + i * 0.225);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 0.38 * R, Math.sin(a) * 0.38 * R);
    ctx.lineTo(Math.cos(a) * 0.52 * R, Math.sin(a) * 0.52 * R);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawEffects(
  ctx: CanvasRenderingContext2D,
  effects: readonly EffectState[],
  g: Geometry,
  c: Colors,
  width: number,
): void {
  for (const e of effects) {
    switch (e.kind) {
      case 'sweat':
        sweat(ctx, g, e, c, width);
        break;
      case 'anger':
        anger(ctx, g, e);
        break;
      case 'sparkle':
        sparkles(ctx, g, e, c, width);
        break;
      case 'question':
        glyph(ctx, g, e, '?', '#ffffff', c);
        break;
      case 'exclaim':
        glyph(ctx, g, e, '!', '#ffe066', c);
        break;
      case 'hearts':
        hearts(ctx, g, e, c, width);
        break;
      case 'tears':
        tears(ctx, g, e);
        break;
      case 'shock-lines':
        shockLines(ctx, g, e, c);
        break;
      case 'idea':
        idea(ctx, g, e, c, width);
        break;
    }
  }
}
