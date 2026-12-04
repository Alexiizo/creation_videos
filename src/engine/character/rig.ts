// The mascot's geometry in its own space: the head centre is (0, 0) and the head radius is HEAD_R pixels at camera
// scale 1. Turning the head (yaw) slides the features on a sphere and foreshortens the far side: a 2.5D head that
// feels round without any 3D engine.

import type { MascotLook } from '../../shared/schemas/mascot';
import { shade } from '../core/color';
import { clamp } from '../core/math';
import type { FaceParams } from './expressions';

export const HEAD_R = 190;

export interface EyeAnchor {
  x: number;
  y: number;
  /** Horizontal squash from the head turn (the eye turning away is narrower). */
  sx: number;
  side: -1 | 1;
}

export interface Geometry {
  R: number;
  /** Half width / half height of the head in pixels. */
  hw: number;
  hh: number;
  /** Offset of the whole face (head turn and nod). */
  fx: number;
  fy: number;
  eyes: [EyeAnchor, EyeAnchor];
  nose: { x: number; y: number };
  mouth: { x: number; y: number; w: number };
  ears: [{ x: number; y: number }, { x: number; y: number }];
  /** Lower-jaw horizontal shift (the chin follows the face). */
  chin: number;
  yaw: number;
}

export interface Colors {
  skin: string;
  skinShade: string;
  skinLight: string;
  skinDeep: string;
  ink: string;
  hair: string;
  hairShade: string;
  hairLight: string;
  outfit: string;
  outfitShade: string;
  outfitLight: string;
  accent: string;
  blush: string;
  mouth: string;
  tongue: string;
  iris: string;
  brows: string;
  accessory: string;
}

export function colorsOf(look: MascotLook): Colors {
  return {
    skin: look.skin,
    skinShade: shade(look.skin, -0.16),
    skinLight: shade(look.skin, 0.16),
    skinDeep: shade(look.skin, -0.32),
    ink: look.outline.color,
    hair: look.hair.color,
    hairShade: shade(look.hair.color, -0.22),
    hairLight: shade(look.hair.color, 0.22),
    outfit: look.outfit.color,
    outfitShade: shade(look.outfit.color, -0.2),
    outfitLight: shade(look.outfit.color, 0.15),
    accent: look.outfit.accent,
    blush: '#ff6f8e',
    mouth: '#4a1530',
    tongue: '#ef7b8c',
    iris: look.eyes.iris,
    brows: look.brows.color,
    accessory: look.accessoryColor,
  };
}

export function geometryOf(look: MascotLook, face: FaceParams): Geometry {
  const R = HEAD_R;
  const hw = R * look.headWidth;
  const hh = R * look.headHeight;
  const yaw = clamp(face.yaw, -0.6, 0.6);
  const pitch = clamp(face.pitch, -0.4, 0.4);
  const fx = Math.sin(yaw) * R * 0.5;
  const fy = Math.sin(pitch) * R * 0.32;
  const spacing = R * 0.37 * look.eyes.spacing;
  const eye = (side: -1 | 1): EyeAnchor => {
    // On a sphere, the eye on the side the head turns to moves less and gets narrower.
    const azimuth = side * 0.62 + yaw;
    const x = (Math.sin(azimuth) / Math.sin(0.62)) * spacing;
    const sx = clamp(Math.cos(azimuth) / Math.cos(0.62), 0.45, 1.12);
    return { x, y: R * 0.08 + fy, sx, side };
  };
  return {
    R,
    hw,
    hh,
    fx,
    fy,
    eyes: [eye(-1), eye(1)],
    nose: { x: fx * 1.28, y: R * 0.36 + fy * 1.1 },
    mouth: { x: fx * 1.1, y: R * 0.58 + fy * 1.15, w: R * 0.44 },
    ears: [
      { x: -hw * Math.cos(yaw) * 0.97 + fx * 0.15, y: R * 0.14 + fy * 0.5 },
      { x: hw * Math.cos(yaw) * 0.97 + fx * 0.15, y: R * 0.14 + fy * 0.5 },
    ],
    chin: Math.sin(yaw) * R * 0.12,
    yaw,
  };
}

const SHAPES: Record<MascotLook['headShape'], { n: number; jaw: number; crown: number }> = {
  round: { n: 2.2, jaw: 0.9, crown: 1 },
  oval: { n: 2.05, jaw: 0.84, crown: 0.98 },
  bean: { n: 2.35, jaw: 0.8, crown: 1.05 },
  square: { n: 3.1, jaw: 0.95, crown: 1 },
};

/** The head outline as a polygon (smooth at this resolution): superellipse, narrower jaw, chin following the face. */
export function headOutline(look: MascotLook, g: Geometry, points = 84): Array<[number, number]> {
  const s = SHAPES[look.headShape];
  const out: Array<[number, number]> = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    let x = Math.sign(c) * Math.abs(c) ** (2 / s.n) * g.hw;
    const y = Math.sign(sn) * Math.abs(sn) ** (2 / s.n) * g.hh;
    if (y > 0) {
      const k = (y / g.hh) ** 1.6;
      x *= 1 - (1 - s.jaw) * k;
      x += g.chin * (y / g.hh) ** 2;
    } else {
      x *= s.crown;
    }
    out.push([x, y]);
  }
  return out;
}

export function tracePolygon(ctx: CanvasRenderingContext2D, pts: ReadonlyArray<readonly [number, number]>): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

/** Fill then outline with the mascot's ink (round joins: no sharp corners anywhere). */
export function fillStroke(ctx: CanvasRenderingContext2D, fill: string, ink: string, width: number): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (width > 0) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
