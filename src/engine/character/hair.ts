// Hair, hats, glasses, facial hair and ears. Shapes are built from simple primitives; unions of shapes get a clean
// outline with the "thick ink stroke under the fill" technique (no inner seams).

import type { MascotLook } from '../../shared/schemas/mascot';
import { shade, withAlpha } from '../core/color';
import { prng } from '../core/math';
import { type Colors, fillStroke, type Geometry } from './rig';

type Shape = (ctx: CanvasRenderingContext2D) => void;

/** Draws a union of shapes with one clean outline. */
export function union(
  ctx: CanvasRenderingContext2D,
  shapes: readonly Shape[],
  fill: string,
  ink: string,
  width: number,
): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (width > 0) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = width * 2;
    for (const s of shapes) {
      ctx.beginPath();
      s(ctx);
      ctx.stroke();
    }
  }
  ctx.fillStyle = fill;
  for (const s of shapes) {
    ctx.beginPath();
    s(ctx);
    ctx.fill();
  }
}

const circle =
  (x: number, y: number, r: number): Shape =>
  (ctx) =>
    ctx.arc(x, y, r, 0, Math.PI * 2);
const ellipse =
  (x: number, y: number, rx: number, ry: number, rot = 0): Shape =>
  (ctx) =>
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);

/** A hair cap that hugs the top of the head and ends in a fringe line across the forehead. */
function capShape(g: Geometry, fringe: Array<[number, number]>, volume: number, bumps = 0, seed = 1): Shape {
  return (ctx) => {
    const r = prng(seed);
    const sideY = -0.02 * g.R;
    const steps = 28;
    ctx.moveTo(-g.hw * 1.0, sideY);
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI + (i / steps) * Math.PI;
      const bump = bumps > 0 ? Math.abs(Math.sin((i / steps) * Math.PI * bumps)) * 0.07 * g.R * (0.7 + r() * 0.6) : 0;
      const x = Math.cos(a) * (g.hw * volume + bump) + g.fx * 0.08;
      const y = Math.sin(a) * (g.hh * volume + bump) * 1.0;
      ctx.lineTo(x, Math.min(y, sideY));
    }
    ctx.lineTo(g.hw * 1.0, sideY);
    for (const [x, y] of fringe) ctx.lineTo(x * g.hw + g.fx * 0.65, y * g.R + g.fy * 0.4);
    ctx.closePath();
  };
}

/** Anime-style shine: two thin curved strokes on the lit side (light comes from the top left). */
function shine(ctx: CanvasRenderingContext2D, g: Geometry, c: Colors): void {
  ctx.save();
  ctx.strokeStyle = withAlpha(c.hairLight, 0.8);
  ctx.lineCap = 'round';
  const cx = g.fx * 0.15;
  const cy = -0.12 * g.R;
  ctx.lineWidth = g.R * 0.055;
  ctx.beginPath();
  ctx.ellipse(cx, cy, g.hw * 0.84, g.hh * 0.82, 0, Math.PI * 1.18, Math.PI * 1.34);
  ctx.stroke();
  ctx.lineWidth = g.R * 0.04;
  ctx.beginPath();
  ctx.ellipse(cx, cy, g.hw * 0.84, g.hh * 0.82, 0, Math.PI * 1.39, Math.PI * 1.45);
  ctx.stroke();
  ctx.restore();
}

/** A lock of the fringe: a curved, pointed clump hanging from inside the cap. Units: x in half-widths, y in radii. */
interface Lock {
  x: number;
  y: number;
  /** Half-width at the root. */
  root: number;
  /** Sideways sweep of the tip. */
  bend: number;
}

const LOCK_ROOT_Y = -0.68;

function lockShape(g: Geometry, l: Lock): Shape {
  const toX = (v: number): number => v * g.hw + g.fx * 0.65;
  const toY = (v: number): number => v * g.R + g.fy * 0.4;
  return (ctx) => {
    ctx.moveTo(toX(l.x - l.root), toY(LOCK_ROOT_Y));
    ctx.quadraticCurveTo(toX(l.x - l.root * 0.95), toY(l.y - 0.12), toX(l.x + l.bend), toY(l.y));
    ctx.quadraticCurveTo(toX(l.x + l.root * 0.45), toY(l.y - 0.16), toX(l.x + l.root), toY(LOCK_ROOT_Y));
    ctx.closePath();
  };
}

const MESSY_LOCKS: readonly Lock[] = [
  { x: 0.8, y: -0.3, root: 0.2, bend: -0.12 },
  { x: 0.46, y: -0.37, root: 0.25, bend: -0.15 },
  { x: 0.08, y: -0.41, root: 0.27, bend: -0.17 },
  { x: -0.32, y: -0.38, root: 0.26, bend: -0.15 },
  { x: -0.68, y: -0.29, root: 0.22, bend: -0.12 },
];

/** A cowlick on the crown: personality in one curve. */
function cowlick(g: Geometry): Shape {
  const R = g.R;
  const x0 = 0.1 * R + g.fx * 0.2;
  const y0 = -g.hh * 1.02;
  return (ctx) => {
    ctx.moveTo(x0 - 0.1 * R, y0 + 0.08 * R);
    ctx.quadraticCurveTo(x0 - 0.02 * R, y0 - 0.28 * R, x0 + 0.26 * R, y0 - 0.24 * R);
    ctx.quadraticCurveTo(x0 + 0.06 * R, y0 - 0.14 * R, x0 + 0.12 * R, y0 + 0.08 * R);
    ctx.closePath();
  };
}

/** Hair drawn BEHIND the head and body (long hair, bob, ponytail, bun). */
export function drawHairBack(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  sway: number,
  width: number,
): void {
  const R = g.R;
  const back = -g.fx * 0.15;
  switch (look.hair.style) {
    case 'bob':
      union(
        ctx,
        [ellipse(back, -0.05 * R, g.hw * 1.17, g.hh * 1.08), ellipse(back, 0.45 * R, g.hw * 1.12, 0.45 * R)],
        c.hair,
        c.ink,
        width,
      );
      return;
    case 'long': {
      const s = sway * R * 0.25;
      union(
        ctx,
        [
          ellipse(back, -0.05 * R, g.hw * 1.15, g.hh * 1.08),
          (cx) => {
            cx.moveTo(-g.hw * 1.15 + back, 0);
            cx.quadraticCurveTo(-g.hw * 1.35 + back + s, 1.6 * R, -g.hw * 1.05 + back + s * 1.4, 2.5 * R);
            cx.lineTo(g.hw * 1.05 + back + s * 1.4, 2.5 * R);
            cx.quadraticCurveTo(g.hw * 1.35 + back + s, 1.6 * R, g.hw * 1.15 + back, 0);
            cx.closePath();
          },
        ],
        c.hair,
        c.ink,
        width,
      );
      return;
    }
    case 'ponytail': {
      const s = sway * R * 0.4;
      union(
        ctx,
        [
          (cx) => {
            cx.moveTo(g.hw * 0.55 + back, -g.hh * 0.75);
            cx.quadraticCurveTo(g.hw * 1.45 + back + s, -0.2 * R, g.hw * 1.1 + back + s * 1.6, 1.25 * R);
            cx.quadraticCurveTo(g.hw * 0.95 + back + s, 0.2 * R, g.hw * 0.4 + back, -g.hh * 0.45);
            cx.closePath();
          },
        ],
        c.hair,
        c.ink,
        width,
      );
      return;
    }
    case 'bun':
      union(ctx, [circle(back * 0.5, -g.hh - 0.18 * R, 0.33 * R)], c.hair, c.ink, width);
      return;
    case 'curly':
      union(ctx, [ellipse(back, -0.12 * R, g.hw * 1.2, g.hh * 1.0)], c.hairShade, c.ink, width);
      return;
    default:
      return;
  }
}

/** Hair drawn on top of the head (cap, fringe, curls). */
export function drawHairFront(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  seed: number,
  width: number,
): void {
  const R = g.R;
  const shapes: Shape[] = [];
  switch (look.hair.style) {
    case 'messy':
      shapes.push(
        capShape(
          g,
          [
            [0.95, -0.12],
            [0.72, -0.5],
            [0.3, -0.62],
            [-0.2, -0.64],
            [-0.66, -0.52],
            [-0.95, -0.15],
          ],
          1.1,
          5,
          seed,
        ),
        ...MESSY_LOCKS.map((l) => lockShape(g, l)),
        cowlick(g),
      );
      break;
    case 'short':
      shapes.push(
        capShape(
          g,
          [
            [0.95, -0.2],
            [0.75, -0.48],
            [0.3, -0.62],
            [-0.2, -0.66],
            [-0.6, -0.56],
            [-0.92, -0.25],
          ],
          1.06,
        ),
      );
      break;
    case 'sidepart':
      shapes.push(
        capShape(
          g,
          [
            [0.96, -0.12],
            [0.8, -0.36],
            [0.5, -0.5],
            [0.1, -0.56],
            [-0.3, -0.64],
            [-0.55, -0.72],
            [-0.7, -0.62],
            [-0.94, -0.3],
          ],
          1.08,
        ),
      );
      break;
    case 'buzz':
      ctx.save();
      shapes.push(
        capShape(
          g,
          [
            [0.92, -0.25],
            [0.5, -0.6],
            [0, -0.68],
            [-0.5, -0.6],
            [-0.92, -0.25],
          ],
          1.0,
        ),
      );
      ctx.globalAlpha = 0.85;
      union(ctx, shapes, c.hair, c.ink, 0);
      ctx.restore();
      return;
    case 'bob':
    case 'long':
      shapes.push(
        capShape(
          g,
          [
            [0.98, 0.05],
            [0.9, -0.3],
            [0.55, -0.44],
            [0.12, -0.5],
            [-0.12, -0.5],
            [-0.55, -0.44],
            [-0.9, -0.3],
            [-0.98, 0.05],
          ],
          1.08,
        ),
      );
      // Side locks in front of the ears.
      shapes.push(
        ellipse(-g.hw * 0.93 + g.fx * 0.2, 0.18 * R, 0.17 * R, 0.5 * R, 0.1),
        ellipse(g.hw * 0.93 + g.fx * 0.2, 0.18 * R, 0.17 * R, 0.5 * R, -0.1),
      );
      break;
    case 'bun':
    case 'ponytail':
      shapes.push(
        capShape(
          g,
          [
            [0.96, -0.1],
            [0.7, -0.42],
            [0.25, -0.55],
            [-0.25, -0.55],
            [-0.7, -0.42],
            [-0.96, -0.1],
          ],
          1.05,
        ),
      );
      break;
    case 'curly': {
      const r = prng(seed);
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 1.04 + (i / 10) * Math.PI * 0.92;
        const rad = 0.27 * R + r() * 0.07 * R;
        shapes.push(circle(Math.cos(a) * g.hw * 1.0 + g.fx * 0.1, Math.sin(a) * g.hh * 0.98 - 0.05 * R, rad));
      }
      for (let i = 0; i < 6; i++) {
        const x = (-0.75 + i * 0.3) * g.hw + g.fx * 0.6;
        shapes.push(circle(x, -0.56 * R + (i % 2) * 0.05 * R + g.fy * 0.4, 0.19 * R + r() * 0.04 * R));
      }
      shapes.push(ellipse(g.fx * 0.15, -0.82 * R, g.hw * 0.85, 0.36 * R));
      break;
    }
    case 'tuft':
      shapes.push((cx) => {
        cx.moveTo(-0.12 * R + g.fx * 0.3, -g.hh * 0.95);
        cx.quadraticCurveTo(-0.05 * R + g.fx * 0.3, -g.hh * 1.35, 0.22 * R + g.fx * 0.3, -g.hh * 1.25);
        cx.quadraticCurveTo(0.02 * R + g.fx * 0.3, -g.hh * 1.18, 0.1 * R + g.fx * 0.3, -g.hh * 0.95);
        cx.closePath();
      });
      break;
    case 'none':
      return;
  }
  if (shapes.length === 0) return;
  union(ctx, shapes, c.hair, c.ink, width);
  if (look.hair.style === 'curly') {
    // Curl marks give texture without noise.
    const r = prng(seed + 3);
    ctx.strokeStyle = c.hairShade;
    ctx.lineWidth = width * 0.8;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 1.1 + r() * Math.PI * 0.8;
      const x = Math.cos(a) * g.hw * (0.55 + r() * 0.3) + g.fx * 0.2;
      const y = Math.sin(a) * g.hh * (0.6 + r() * 0.25) - 0.1 * R;
      ctx.beginPath();
      ctx.arc(x, y, 0.07 * R, 0.2, Math.PI * 1.3);
      ctx.stroke();
    }
  } else {
    shine(ctx, g, c);
  }
}

export function drawEars(ctx: CanvasRenderingContext2D, look: MascotLook, c: Colors, g: Geometry, width: number): void {
  const R = g.R;
  switch (look.ears) {
    case 'human':
      for (const [k, e] of g.ears.entries()) {
        const dir = k === 0 ? -1 : 1;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, 0.15 * R, 0.21 * R, dir * 0.12, 0, Math.PI * 2);
        fillStroke(ctx, c.skin, c.ink, width);
        ctx.beginPath();
        ctx.ellipse(e.x + dir * 0.02 * R, e.y, 0.075 * R, 0.12 * R, dir * 0.12, -Math.PI * 0.5, Math.PI * 0.5, dir < 0);
        ctx.strokeStyle = c.skinDeep;
        ctx.lineWidth = width * 0.8;
        ctx.stroke();
        if (look.accessories.includes('earrings')) {
          ctx.beginPath();
          ctx.arc(e.x + dir * 0.02 * R, e.y + 0.24 * R, 0.045 * R, 0, Math.PI * 2);
          fillStroke(ctx, '#f6c445', c.ink, width * 0.7);
        }
      }
      return;
    case 'cat':
      for (const dir of [-1, 1] as const) {
        const bx = dir * g.hw * 0.62 + g.fx * 0.1;
        ctx.beginPath();
        ctx.moveTo(bx - 0.3 * R, -g.hh * 0.62);
        ctx.quadraticCurveTo(bx + dir * 0.18 * R, -g.hh * 1.45, bx + dir * 0.22 * R, -g.hh * 1.38);
        ctx.quadraticCurveTo(bx + dir * 0.35 * R, -g.hh * 0.9, bx + 0.3 * R, -g.hh * 0.55);
        ctx.closePath();
        fillStroke(ctx, c.skin, c.ink, width);
        ctx.beginPath();
        ctx.moveTo(bx - 0.14 * R, -g.hh * 0.75);
        ctx.quadraticCurveTo(bx + dir * 0.14 * R, -g.hh * 1.25, bx + dir * 0.16 * R, -g.hh * 1.2);
        ctx.quadraticCurveTo(bx + dir * 0.2 * R, -g.hh * 0.95, bx + 0.14 * R, -g.hh * 0.7);
        ctx.closePath();
        ctx.fillStyle = withAlpha(c.blush, 0.55);
        ctx.fill();
      }
      return;
    case 'bear':
      for (const dir of [-1, 1] as const) {
        const x = dir * g.hw * 0.72 + g.fx * 0.1;
        ctx.beginPath();
        ctx.arc(x, -g.hh * 0.78, 0.27 * R, 0, Math.PI * 2);
        fillStroke(ctx, c.skin, c.ink, width);
        ctx.beginPath();
        ctx.arc(x, -g.hh * 0.76, 0.14 * R, 0, Math.PI * 2);
        ctx.fillStyle = c.skinShade;
        ctx.fill();
      }
      return;
    case 'bunny':
      for (const dir of [-1, 1] as const) {
        const x = dir * g.hw * 0.4 + g.fx * 0.1;
        ctx.beginPath();
        ctx.ellipse(x, -g.hh * 1.45, 0.17 * R, 0.62 * R, dir * 0.18, 0, Math.PI * 2);
        fillStroke(ctx, c.skin, c.ink, width);
        ctx.beginPath();
        ctx.ellipse(x, -g.hh * 1.42, 0.08 * R, 0.45 * R, dir * 0.18, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(c.blush, 0.5);
        ctx.fill();
      }
      return;
    case 'none':
      return;
  }
}

/** Beard and mustache: drawn after the head skin and before the mouth (the mouth stays readable on top). */
export function drawFacialHair(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  width: number,
): void {
  const R = g.R;
  if (look.accessories.includes('beard')) {
    ctx.beginPath();
    ctx.moveTo(-g.hw * 0.93, 0.05 * R);
    ctx.quadraticCurveTo(-g.hw * 0.95 + g.chin * 0.3, 0.85 * R, g.chin * 0.6 + g.fx * 0.4, g.hh * 1.12);
    ctx.quadraticCurveTo(g.hw * 0.95 + g.chin * 0.3, 0.85 * R, g.hw * 0.93, 0.05 * R);
    ctx.quadraticCurveTo(g.hw * 0.7, 0.42 * R, g.mouth.x + 0.3 * R, g.mouth.y - 0.08 * R);
    ctx.quadraticCurveTo(g.mouth.x, g.mouth.y - 0.16 * R, g.mouth.x - 0.3 * R, g.mouth.y - 0.08 * R);
    ctx.quadraticCurveTo(-g.hw * 0.7, 0.42 * R, -g.hw * 0.93, 0.05 * R);
    ctx.closePath();
    fillStroke(ctx, c.hair, c.ink, width);
    // The mouth area stays skin-coloured so lips read clearly.
    ctx.beginPath();
    ctx.ellipse(g.mouth.x, g.mouth.y + 0.06 * R, g.mouth.w * 0.62, 0.17 * R, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(c.skin, -0.05);
    ctx.fill();
  }
  if (look.accessories.includes('mustache') || look.accessories.includes('beard')) {
    const y = g.mouth.y - 0.09 * R;
    union(
      ctx,
      [
        ellipse(g.mouth.x - 0.12 * R, y, 0.16 * R, 0.065 * R, 0.25),
        ellipse(g.mouth.x + 0.12 * R, y, 0.16 * R, 0.065 * R, -0.25),
      ],
      c.hair,
      c.ink,
      width * 0.8,
    );
  }
}

/** Hats, headphones and glasses (in front of the hair). */
export function drawHeadwear(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  width: number,
): void {
  const R = g.R;
  const acc = look.accessories;
  if (acc.includes('beanie')) {
    union(
      ctx,
      [
        (cx) => {
          cx.moveTo(-g.hw * 1.04, -0.42 * R);
          cx.bezierCurveTo(-g.hw * 1.05, -g.hh * 1.35, g.hw * 1.05, -g.hh * 1.35, g.hw * 1.04, -0.42 * R);
          cx.closePath();
        },
      ],
      c.accessory,
      c.ink,
      width,
    );
    ctx.beginPath();
    ctx.roundRect(-g.hw * 1.08, -0.62 * R + g.fy * 0.3, g.hw * 2.16, 0.26 * R, 0.1 * R);
    fillStroke(ctx, shade(c.accessory, -0.15), c.ink, width);
  }
  if (acc.includes('cap')) {
    union(
      ctx,
      [
        (cx) => {
          cx.moveTo(-g.hw * 1.02, -0.4 * R);
          cx.bezierCurveTo(-g.hw * 1.0, -g.hh * 1.28, g.hw * 1.0, -g.hh * 1.28, g.hw * 1.02, -0.4 * R);
          cx.closePath();
        },
      ],
      c.accessory,
      c.ink,
      width,
    );
    ctx.beginPath();
    ctx.ellipse(g.fx * 0.9, -0.42 * R + g.fy * 0.5, g.hw * 0.95, 0.13 * R, 0, Math.PI * 1.0, Math.PI * 2);
    ctx.lineTo(g.fx * 0.9 + g.hw * 0.95, -0.42 * R + g.fy * 0.5);
    ctx.ellipse(g.fx * 0.9, -0.42 * R + g.fy * 0.5, g.hw * 0.95, 0.1 * R, 0, 0, Math.PI);
    fillStroke(ctx, shade(c.accessory, -0.18), c.ink, width);
  }
  if (acc.includes('headphones')) {
    ctx.beginPath();
    ctx.ellipse(g.fx * 0.05, -0.05 * R, g.hw * 1.12, g.hh * 1.12, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 0.17 * R + width * 2;
    ctx.stroke();
    ctx.strokeStyle = c.accessory;
    ctx.lineWidth = 0.17 * R;
    ctx.stroke();
    for (const e of g.ears) {
      ctx.beginPath();
      ctx.roundRect(e.x - 0.13 * R, e.y - 0.24 * R, 0.26 * R, 0.48 * R, 0.12 * R);
      fillStroke(ctx, c.accessory, c.ink, width);
    }
  }
  const glasses = acc.includes('glasses') || acc.includes('round-glasses') || acc.includes('sunglasses');
  if (glasses) {
    const round = acc.includes('round-glasses');
    const dark = acc.includes('sunglasses');
    const size = look.eyes.size;
    for (const e of g.eyes) {
      const rx = 0.25 * R * size * e.sx;
      const ry = (round ? 0.25 : 0.21) * R * size;
      ctx.beginPath();
      if (round) ctx.ellipse(e.x, e.y, rx, ry, 0, 0, Math.PI * 2);
      else ctx.roundRect(e.x - rx, e.y - ry, rx * 2, ry * 2, 0.09 * R);
      ctx.fillStyle = dark ? 'rgba(20,16,30,0.92)' : 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.strokeStyle = c.accessory;
      ctx.lineWidth = width * 1.5;
      ctx.stroke();
      if (dark) {
        ctx.beginPath();
        ctx.moveTo(e.x - rx * 0.5, e.y - ry * 0.45);
        ctx.lineTo(e.x - rx * 0.1, e.y - ry * 0.45);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = width * 1.2;
        ctx.stroke();
      }
    }
    const [l, r] = g.eyes;
    ctx.beginPath();
    ctx.moveTo(l.x + 0.25 * R * size * l.sx, l.y - 0.03 * R);
    ctx.quadraticCurveTo((l.x + r.x) / 2, l.y - 0.1 * R, r.x - 0.25 * R * size * r.sx, r.y - 0.03 * R);
    ctx.strokeStyle = c.accessory;
    ctx.lineWidth = width * 1.5;
    ctx.stroke();
  }
}
