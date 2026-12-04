// Neck, shoulders and outfit. In a facecam the body is a frame for the face: simple, solid, breathing.

import type { MascotLook } from '../../shared/schemas/mascot';
import { withAlpha } from '../core/color';
import { union } from './hair';
import { type Colors, fillStroke, type Geometry } from './rig';

export interface BodyMotion {
  /** Shoulders raised (shrug, fear), -0.5..1. */
  shoulders: number;
  breath: number;
}

/** Where the shoulders are (the arms start there). */
export function shoulderPoints(
  g: Geometry,
  m: BodyMotion,
): { left: { x: number; y: number }; right: { x: number; y: number } } {
  const y = 1.78 * g.R - m.shoulders * 0.2 * g.R - m.breath * 0.012 * g.R;
  return { left: { x: -1.38 * g.R, y }, right: { x: 1.38 * g.R, y } };
}

function torsoPath(ctx: CanvasRenderingContext2D, g: Geometry, m: BodyMotion): void {
  const R = g.R;
  const s = shoulderPoints(g, m);
  const neckY = 1.28 * R;
  ctx.moveTo(-0.3 * R, neckY);
  ctx.bezierCurveTo(
    -0.75 * R,
    neckY + 0.12 * R,
    s.left.x + 0.25 * R,
    s.left.y - 0.12 * R,
    s.left.x,
    s.left.y + 0.05 * R,
  );
  ctx.quadraticCurveTo(s.left.x - 0.3 * R, s.left.y + 0.4 * R, -1.75 * R, 4.4 * R);
  ctx.lineTo(1.75 * R, 4.4 * R);
  ctx.quadraticCurveTo(s.right.x + 0.3 * R, s.right.y + 0.4 * R, s.right.x, s.right.y + 0.05 * R);
  ctx.bezierCurveTo(s.right.x - 0.25 * R, s.right.y - 0.12 * R, 0.75 * R, neckY + 0.12 * R, 0.3 * R, neckY);
  ctx.closePath();
}

export function drawBody(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  m: BodyMotion,
  width: number,
): void {
  const R = g.R;
  if (look.species === 'creature') {
    drawCreatureBody(ctx, c, g, m, width);
    return;
  }
  const outfit = look.outfit.kind;
  // Hood behind the neck.
  if (outfit === 'hoodie') {
    ctx.beginPath();
    ctx.ellipse(0, 1.28 * R - m.shoulders * 0.1 * R, 0.78 * R, 0.3 * R, 0, 0, Math.PI * 2);
    fillStroke(ctx, c.outfitShade, c.ink, width);
  }
  // Neck, with the jaw's shadow.
  ctx.beginPath();
  ctx.roundRect(-0.21 * R, 0.6 * R, 0.42 * R, 0.85 * R, 0.12 * R);
  fillStroke(ctx, c.skin, c.ink, width);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-0.21 * R, 0.6 * R, 0.42 * R, 0.85 * R, 0.12 * R);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(g.chin * 0.5, 0.86 * R, 0.4 * R, 0.2 * R, 0, 0, Math.PI * 2);
  ctx.fillStyle = c.skinShade;
  ctx.fill();
  ctx.restore();

  if (outfit === 'none') return;
  ctx.beginPath();
  torsoPath(ctx, g, m);
  fillStroke(ctx, c.outfit, c.ink, width);
  // Soft shading on the side away from the light (top-left light).
  ctx.save();
  ctx.beginPath();
  torsoPath(ctx, g, m);
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(1.5 * R, 3.0 * R, 0.75 * R, 1.8 * R, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = withAlpha(c.outfitShade, 0.55);
  ctx.fill();
  ctx.restore();
  drawOutfitDetails(ctx, look, c, g, m, width);
}

function drawOutfitDetails(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  m: BodyMotion,
  width: number,
): void {
  const R = g.R;
  const neckY = 1.28 * R;
  switch (look.outfit.kind) {
    case 'hoodie': {
      // Collar opening and drawstrings.
      ctx.beginPath();
      ctx.moveTo(-0.32 * R, neckY + 0.02 * R);
      ctx.quadraticCurveTo(0, neckY + 0.42 * R, 0.32 * R, neckY + 0.02 * R);
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = width;
      ctx.stroke();
      for (const dir of [-1, 1] as const) {
        const x = dir * 0.16 * R;
        const swing = m.breath * 0.01 * R;
        ctx.beginPath();
        ctx.moveTo(x, neckY + 0.2 * R);
        ctx.quadraticCurveTo(x + dir * 0.03 * R + swing, neckY + 0.6 * R, x + dir * 0.02 * R, neckY + 0.92 * R);
        ctx.strokeStyle = c.ink;
        ctx.lineWidth = width * 2.6;
        ctx.stroke();
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = width * 1.3;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(x + dir * 0.02 * R - 0.03 * R, neckY + 0.9 * R, 0.06 * R, 0.12 * R, 0.02 * R);
        fillStroke(ctx, c.accent, c.ink, width * 0.8);
      }
      return;
    }
    case 'tshirt':
    case 'sweater': {
      const band = look.outfit.kind === 'sweater' ? 0.13 * R : 0.08 * R;
      ctx.beginPath();
      ctx.moveTo(-0.33 * R, neckY);
      ctx.quadraticCurveTo(0, neckY + 0.36 * R, 0.33 * R, neckY);
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = band + width * 2;
      ctx.stroke();
      ctx.strokeStyle = look.outfit.kind === 'sweater' ? c.outfitShade : c.accent;
      ctx.lineWidth = band;
      ctx.stroke();
      return;
    }
    case 'shirt': {
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(0, neckY + 0.32 * R);
        ctx.lineTo(dir * 0.42 * R, neckY - 0.02 * R);
        ctx.lineTo(dir * 0.5 * R, neckY + 0.28 * R);
        ctx.closePath();
        fillStroke(ctx, c.accent, c.ink, width);
      }
      ctx.fillStyle = c.ink;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, neckY + (0.55 + i * 0.4) * R, 0.035 * R, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    case 'jacket': {
      // T-shirt underneath, open jacket over it.
      ctx.beginPath();
      ctx.moveTo(-0.4 * R, neckY + 0.04 * R);
      ctx.quadraticCurveTo(0, neckY + 0.3 * R, 0.4 * R, neckY + 0.04 * R);
      ctx.lineTo(0.3 * R, 4.4 * R);
      ctx.lineTo(-0.3 * R, 4.4 * R);
      ctx.closePath();
      fillStroke(ctx, c.accent, c.ink, width);
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(dir * 0.4 * R, neckY + 0.04 * R);
        ctx.lineTo(dir * 0.62 * R, neckY + 0.9 * R);
        ctx.lineTo(dir * 0.3 * R, 2.4 * R);
        ctx.strokeStyle = c.ink;
        ctx.lineWidth = width;
        ctx.stroke();
      }
      return;
    }
    case 'none':
      return;
  }
}

function drawCreatureBody(ctx: CanvasRenderingContext2D, c: Colors, g: Geometry, m: BodyMotion, width: number): void {
  const R = g.R;
  const lift = m.shoulders * 0.15 * R + m.breath * 0.012 * R;
  union(
    ctx,
    [
      (cx) => {
        cx.moveTo(-0.7 * R, 0.6 * R);
        cx.bezierCurveTo(-1.5 * R, 1.3 * R - lift, -1.85 * R, 2.6 * R, -1.8 * R, 4.4 * R);
        cx.lineTo(1.8 * R, 4.4 * R);
        cx.bezierCurveTo(1.85 * R, 2.6 * R, 1.5 * R, 1.3 * R - lift, 0.7 * R, 0.6 * R);
        cx.closePath();
      },
    ],
    c.skin,
    c.ink,
    width,
  );
  ctx.beginPath();
  ctx.ellipse(0, 2.9 * R, 0.95 * R, 1.35 * R, 0, 0, Math.PI * 2);
  ctx.fillStyle = withAlpha(c.skinLight, 0.85);
  ctx.fill();
}
