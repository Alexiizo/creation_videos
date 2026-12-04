// Eyes, brows, nose, mouth, cheeks. Big readable shapes: on a phone, the face must read from across the room.

import type { MascotLook } from '../../shared/schemas/mascot';
import { shade, withAlpha } from '../core/color';
import { clamp, TAU } from '../core/math';
import type { FaceParams } from './expressions';
import type { MouthShape } from './mouth';
import type { Colors, EyeAnchor, Geometry } from './rig';

/** Below this visible aperture (in eye half-heights, 2 = wide open), an eye is drawn closed: a slit reads as creepy. */
const CLOSED_APERTURE = 0.42;
const SCLERA = '#fffdf9';
const PUPIL = '#120c16';
const TEETH = '#fffaf2';

type ClosedKind = 'happy' | 'squeeze' | 'relaxed';

interface EyeState {
  open: number;
  squint: number;
  browAngle: number;
}

function eyeState(face: FaceParams, side: -1 | 1, blink: number): EyeState {
  const open = side < 0 ? face.eyeOpenL : face.eyeOpenR;
  return {
    open: clamp(open * (1 - blink), 0, 1.35),
    squint: clamp(side < 0 ? face.squintL : face.squintR),
    browAngle: side < 0 ? face.browAngleL : face.browAngleR,
  };
}

function closedKind(face: FaceParams, s: EyeState): ClosedKind {
  if (face.smile > 0.3) return 'happy';
  if (s.squint > 0.45) return 'squeeze';
  return 'relaxed';
}

/** A closed eye: ^ when happy, > < when squeezed shut, a relaxed curve otherwise (blink, calm). */
function closedEye(
  ctx: CanvasRenderingContext2D,
  e: EyeAnchor,
  rx: number,
  ry: number,
  kind: ClosedKind,
  ink: string,
  width: number,
): void {
  const inner = -e.side;
  ctx.beginPath();
  switch (kind) {
    case 'happy':
      ctx.moveTo(e.x - rx * 0.95, e.y + ry * 0.22);
      ctx.quadraticCurveTo(e.x, e.y - ry * 0.8, e.x + rx * 0.95, e.y + ry * 0.22);
      break;
    case 'squeeze':
      ctx.moveTo(e.x - inner * rx * 0.75, e.y - ry * 0.42);
      ctx.lineTo(e.x + inner * rx * 0.65, e.y);
      ctx.lineTo(e.x - inner * rx * 0.75, e.y + ry * 0.42);
      break;
    case 'relaxed':
      ctx.moveTo(e.x - rx, e.y + ry * 0.05);
      ctx.quadraticCurveTo(e.x, e.y + ry * 0.45, e.x + rx, e.y + ry * 0.05);
      break;
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = width * 1.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawIris(
  ctx: CanvasRenderingContext2D,
  c: Colors,
  face: FaceParams,
  e: EyeAnchor,
  rx: number,
  ry: number,
): void {
  // Small pupils read as shock or fear, big ones as wonder: the whole iris scales.
  const scale = clamp(face.pupil, 0.4, 1.4) ** 1.4;
  const ri = Math.min(rx / Math.max(e.sx, 0.5), ry) * 0.6 * scale;
  const irx = ri * e.sx ** 0.7;
  const ix = e.x + clamp(face.lookX, -1.2, 1.2) * (rx - irx * 0.75) * 0.95;
  const iy = e.y + clamp(face.lookY, -1.2, 1.2) * (ry - ri * 0.6) * 0.85 + ry * 0.04;
  ctx.beginPath();
  ctx.ellipse(ix, iy, irx, ri, 0, 0, TAU);
  ctx.fillStyle = shade(c.iris, -0.25);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ix, iy + ri * 0.12, irx * 0.82, ri * 0.8, 0, 0, TAU);
  ctx.fillStyle = c.iris;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ix, iy + ri * 0.05, irx * 0.5, ri * 0.5, 0, 0, TAU);
  ctx.fillStyle = PUPIL;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(ix + irx * 0.34, iy - ri * 0.36, irx * 0.3, ri * 0.3, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ix - irx * 0.32, iy + ri * 0.36, irx * 0.13, ri * 0.13, 0, 0, TAU);
  ctx.fill();
}

interface Lid {
  innerX: number;
  outerX: number;
  innerY: number;
  outerY: number;
  peakY: number;
}

function upperLid(e: EyeAnchor, rx: number, ry: number, s: EyeState): Lid {
  const inner = -e.side;
  const open = Math.min(s.open, 1);
  const lidY = e.y - ry + 2 * ry * (1 - open);
  // Angry: the inner corner comes down; worried/sad: the outer corner comes down.
  const tiltInner = Math.max(0, -s.browAngle) * ry * 0.42 - Math.max(0, s.browAngle) * ry * 0.12;
  const tiltOuter = Math.max(0, s.browAngle) * ry * 0.3;
  const innerY = lidY + tiltInner;
  const outerY = lidY + tiltOuter;
  return {
    innerX: e.x + inner * rx,
    outerX: e.x - inner * rx,
    innerY,
    outerY,
    peakY: Math.min(innerY, outerY) - ry * 0.18 * open,
  };
}

function bigEye(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  e: EyeAnchor,
  face: FaceParams,
  s: EyeState,
  width: number,
): void {
  const R = g.R;
  const size = look.eyes.size;
  const wide = Math.max(0, s.open - 1);
  const rx = R * 0.172 * size * e.sx * (1 + wide * 0.3);
  const ry = R * 0.212 * size * (1 + wide * 0.45);
  if (2 * Math.min(s.open, 1) - s.squint < CLOSED_APERTURE) {
    closedEye(ctx, e, rx, ry, closedKind(face, s), c.ink, width);
    return;
  }
  const inner = -e.side;
  const lid = upperLid(e, rx, ry, s);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(e.x, e.y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = SCLERA;
  ctx.fill();
  ctx.clip();
  drawIris(ctx, c, face, e, rx, ry);
  ctx.beginPath();
  ctx.moveTo(lid.outerX - rx, e.y - ry * 2);
  ctx.lineTo(lid.outerX - inner * rx * 0.05, lid.outerY);
  ctx.quadraticCurveTo(e.x, lid.peakY, lid.innerX, lid.innerY);
  ctx.lineTo(lid.innerX + inner * rx, e.y - ry * 2);
  ctx.closePath();
  ctx.fillStyle = c.skin;
  ctx.fill();
  // Lower lid: rises when smiling or suspicious.
  if (s.squint > 0.02) {
    const lowY = e.y + ry - ry * s.squint;
    ctx.beginPath();
    ctx.moveTo(lid.outerX - rx, e.y + ry * 2);
    ctx.lineTo(lid.outerX, lowY + ry * 0.12);
    ctx.quadraticCurveTo(e.x, lowY - ry * 0.25 * s.squint, lid.innerX, lowY + ry * 0.12);
    ctx.lineTo(lid.innerX + inner * rx, e.y + ry * 2);
    ctx.closePath();
    ctx.fillStyle = c.skin;
    ctx.fill();
  }
  ctx.restore();

  // Outline, then the lash line on the lid edge (thicker: it carries the expression).
  ctx.beginPath();
  ctx.ellipse(e.x, e.y, rx, ry, 0, 0, TAU);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = width * 0.9;
  ctx.stroke();
  if (Math.min(s.open, 1) < 0.97 || Math.abs(s.browAngle) > 0.2) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, rx * 1.02, ry * 1.02, 0, 0, TAU);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(lid.outerX - inner * rx * 0.05, lid.outerY);
    ctx.quadraticCurveTo(e.x, lid.peakY, lid.innerX, lid.innerY);
    ctx.lineWidth = width * 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function dotEye(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  e: EyeAnchor,
  face: FaceParams,
  s: EyeState,
  width: number,
): void {
  const R = g.R;
  const rx = R * 0.088 * look.eyes.size * e.sx * clamp(face.pupil, 0.6, 1.3);
  const ry = R * 0.12 * look.eyes.size * clamp(s.open, 0, 1.3) * (1 - s.squint * 0.35);
  if (s.open < 0.18) {
    closedEye(ctx, e, rx * 1.3, R * 0.06, closedKind(face, s), c.ink, width);
    return;
  }
  const x = e.x + face.lookX * rx * 0.5;
  const y = e.y + face.lookY * R * 0.03;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = c.ink;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + rx * 0.3, y - ry * 0.38, rx * 0.32, Math.min(rx, ry) * 0.32, 0, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

export function drawEyes(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  face: FaceParams,
  blink: number,
  width: number,
): void {
  for (const e of g.eyes) {
    const s = eyeState(face, e.side, blink);
    if (look.eyes.style === 'dot') dotEye(ctx, look, c, g, e, face, s, width);
    else bigEye(ctx, look, c, g, e, face, s, width);
  }
}

const BROW_SEGMENTS = 14;

/** A brow is a tapered stroke: thick at the inner end, thin at the outer end, like an ink brush. */
export function drawBrows(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  face: FaceParams,
): void {
  const R = g.R;
  const eyeRy = R * (look.eyes.style === 'dot' ? 0.12 : 0.212) * look.eyes.size;
  for (const e of g.eyes) {
    const raise = e.side < 0 ? face.browRaiseL : face.browRaiseR;
    const angle = e.side < 0 ? face.browAngleL : face.browAngleR;
    const inner = -e.side;
    const by = e.y - eyeRy - R * 0.13 - raise * R * 0.13;
    const half = R * 0.17 * e.sx;
    const bx = e.x - inner * R * 0.015;
    const p0 = { x: bx - inner * half, y: by + angle * R * 0.03 + Math.max(0, -angle) * R * 0.02 };
    const p2 = { x: bx + inner * half, y: by - angle * R * 0.085 };
    const p1 = { x: bx, y: Math.min(p0.y, p2.y) - R * 0.045 };
    const thick = R * 0.085 * look.brows.thickness;
    const top: Array<[number, number]> = [];
    const bottom: Array<[number, number]> = [];
    for (let i = 0; i <= BROW_SEGMENTS; i++) {
      const t = i / BROW_SEGMENTS;
      const x = (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t ** 2 * p2.x;
      const y = (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t ** 2 * p2.y;
      const dx = 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
      const dy = 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
      const len = Math.hypot(dx, dy) || 1;
      const w = (thick * (0.45 + 0.55 * Math.sin(Math.PI * (0.15 + 0.7 * t)) * (0.55 + 0.45 * t))) / 2;
      top.push([x + (dy / len) * w, y - (dx / len) * w]);
      bottom.push([x - (dy / len) * w, y + (dx / len) * w]);
    }
    ctx.beginPath();
    for (const [x, y] of top) ctx.lineTo(x, y);
    for (const [x, y] of bottom.reverse()) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = c.brows;
    ctx.fill();
    ctx.strokeStyle = c.brows;
    ctx.lineWidth = R * 0.012;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function drawNose(ctx: CanvasRenderingContext2D, look: MascotLook, c: Colors, g: Geometry, width: number): void {
  const R = g.R;
  const { x, y } = g.nose;
  switch (look.nose) {
    case 'button': {
      ctx.beginPath();
      ctx.ellipse(x, y, R * 0.075, R * 0.055, 0, 0, TAU);
      ctx.fillStyle = c.skinShade;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - R * 0.022, y - R * 0.018, R * 0.026, R * 0.018, 0, 0, TAU);
      ctx.fillStyle = c.skinLight;
      ctx.fill();
      return;
    }
    case 'soft': {
      const dir = g.yaw >= 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(x - dir * R * 0.01, y - R * 0.09);
      ctx.quadraticCurveTo(x + dir * R * 0.08, y + R * 0.02, x - dir * R * 0.02, y + R * 0.04);
      ctx.strokeStyle = c.skinDeep;
      ctx.lineWidth = width * 0.9;
      ctx.lineCap = 'round';
      ctx.stroke();
      return;
    }
    case 'line': {
      ctx.beginPath();
      ctx.moveTo(x, y - R * 0.06);
      ctx.lineTo(x + g.fx * 0.05, y + R * 0.03);
      ctx.strokeStyle = c.skinDeep;
      ctx.lineWidth = width * 0.8;
      ctx.lineCap = 'round';
      ctx.stroke();
      return;
    }
    case 'none':
      return;
  }
}

const FRECKLES = [
  [-0.05, -0.02],
  [0.02, 0.025],
  [0.07, -0.015],
] as const;

export function drawCheeks(
  ctx: CanvasRenderingContext2D,
  look: MascotLook,
  c: Colors,
  g: Geometry,
  face: FaceParams,
): void {
  const R = g.R;
  const alpha = clamp(look.blush * 0.32 + face.blush * 0.35, 0, 0.6);
  for (const e of g.eyes) {
    // Slightly outside the eye, above the mouth corners.
    const x = e.x + e.side * R * 0.07;
    const y = g.mouth.y - R * 0.2;
    if (alpha > 0.01) {
      ctx.beginPath();
      ctx.ellipse(x, y, R * 0.12 * e.sx, R * 0.065, 0, 0, TAU);
      ctx.fillStyle = withAlpha(c.blush, alpha);
      ctx.fill();
    }
    if (look.accessories.includes('freckles')) {
      ctx.fillStyle = withAlpha(c.skinDeep, 0.75);
      for (const [dx, dy] of FRECKLES) {
        ctx.beginPath();
        ctx.arc(x + dx * R * e.sx, y + dy * R, R * 0.012, 0, TAU);
        ctx.fill();
      }
    }
  }
}

interface MouthGeometry {
  cx: number;
  left: { x: number; y: number };
  right: { x: number; y: number };
  /** Bezier control heights, and the real highest / lowest points of the opening. */
  topY: number;
  botY: number;
  top: number;
  bottom: number;
  half: number;
  roundness: number;
  openH: number;
  smile: number;
}

/** The open mouth takes the emotion's shape: a "D" when smiling, an upside-down "D" when sad, an "O" when round. */
function mouthGeometry(g: Geometry, face: FaceParams, mouth: MouthShape): MouthGeometry {
  const R = g.R;
  const cx = g.mouth.x;
  const cy = g.mouth.y;
  const half =
    ((g.mouth.w * clamp(mouth.width, 0.4, 1.5) * (1 - mouth.round * 0.4)) / 2) * clamp(Math.cos(g.yaw), 0.75, 1);
  const smile = clamp(face.smile, -1, 1) * (1 - mouth.round * 0.6);
  const lift = R * 0.075;
  const left = { x: cx - half, y: cy - smile * lift + face.smirk * R * 0.02 };
  const right = { x: cx + half, y: cy - smile * lift - face.smirk * R * 0.065 };
  const openH = R * 0.3 * clamp(mouth.open, 0, 1.15) * (1 + mouth.round * 0.25);
  // Share of the opening above the corner line; a cubic whose two control points share one y peaks at 3/4 of it.
  const above = clamp(0.3 - 0.34 * smile, 0.1, 0.68);
  const cornerY = (left.y + right.y) / 2;
  const top = cornerY - openH * above;
  const bottom = cornerY + openH * (1 - above) + Math.max(0, smile) * R * 0.02;
  return {
    cx,
    left,
    right,
    topY: cornerY + (top - cornerY) / 0.75,
    botY: cornerY + (bottom - cornerY) / 0.75,
    top,
    bottom,
    half,
    roundness: 0.55 + mouth.round * 0.35,
    openH,
    smile,
  };
}

function traceMouth(ctx: CanvasRenderingContext2D, m: MouthGeometry): void {
  const k = m.roundness;
  ctx.beginPath();
  ctx.moveTo(m.left.x, m.left.y);
  ctx.bezierCurveTo(m.cx - m.half * k, m.topY, m.cx + m.half * k, m.topY, m.right.x, m.right.y);
  ctx.bezierCurveTo(m.cx + m.half * (k + 0.1), m.botY, m.cx - m.half * (k + 0.1), m.botY, m.left.x, m.left.y);
  ctx.closePath();
}

function closedMouth(
  ctx: CanvasRenderingContext2D,
  c: Colors,
  g: Geometry,
  m: MouthGeometry,
  press: number,
  width: number,
): void {
  const R = g.R;
  ctx.beginPath();
  ctx.moveTo(m.left.x, m.left.y);
  ctx.quadraticCurveTo(m.cx, g.mouth.y + m.smile * R * 0.11, m.right.x, m.right.y);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = width * (1.15 + press * 0.35);
  ctx.stroke();
  if (m.smile <= 0.5) return;
  // Dimples at the corners of a big smile.
  for (const [p, dir] of [
    [m.left, -1],
    [m.right, 1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(p.x - dir * R * 0.01, p.y - R * 0.035);
    ctx.quadraticCurveTo(p.x + dir * R * 0.03, p.y, p.x - dir * R * 0.005, p.y + R * 0.035);
    ctx.lineWidth = width * 0.75;
    ctx.stroke();
  }
}

function drawTeeth(ctx: CanvasRenderingContext2D, g: Geometry, m: MouthGeometry, amount: number, grit: boolean): void {
  const R = g.R;
  const band = m.openH * (0.22 + 0.18 * amount);
  ctx.fillStyle = TEETH;
  ctx.beginPath();
  ctx.moveTo(m.cx - m.half * 1.2, m.topY - R * 0.2);
  ctx.lineTo(m.cx + m.half * 1.2, m.topY - R * 0.2);
  ctx.lineTo(m.cx + m.half * 1.2, Math.min(m.right.y, m.top) + band);
  ctx.quadraticCurveTo(m.cx, m.top + band * 1.25, m.cx - m.half * 1.2, Math.min(m.left.y, m.top) + band);
  ctx.closePath();
  ctx.fill();
  if (!grit) return;
  // Clenched teeth: a lower row too, and the gap between them.
  ctx.beginPath();
  ctx.moveTo(m.cx - m.half * 1.2, m.bottom + R * 0.2);
  ctx.lineTo(m.cx + m.half * 1.2, m.bottom + R * 0.2);
  ctx.lineTo(m.cx + m.half * 1.2, Math.max(m.right.y, m.bottom) - band);
  ctx.quadraticCurveTo(m.cx, m.bottom - band * 1.25, m.cx - m.half * 1.2, Math.max(m.left.y, m.bottom) - band);
  ctx.closePath();
  ctx.fill();
}

export function drawMouth(
  ctx: CanvasRenderingContext2D,
  c: Colors,
  g: Geometry,
  face: FaceParams,
  mouth: MouthShape,
  width: number,
): void {
  const m = mouthGeometry(g, face, mouth);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (m.openH < g.R * 0.018) {
    closedMouth(ctx, c, g, m, mouth.press, width);
    return;
  }
  traceMouth(ctx, m);
  ctx.fillStyle = c.mouth;
  ctx.fill();
  ctx.save();
  traceMouth(ctx, m);
  ctx.clip();
  const grit = face.teeth > 0.5 && m.smile < -0.1;
  if (mouth.tongue > 0.1 && mouth.open > 0.28 && !grit) {
    ctx.beginPath();
    ctx.ellipse(m.cx + m.half * 0.08, m.bottom - m.openH * 0.05, m.half * 0.62, m.openH * 0.38, 0, 0, TAU);
    ctx.fillStyle = c.tongue;
    ctx.fill();
  }
  const teeth = Math.max(mouth.teeth, face.teeth);
  if (teeth > 0.1 && mouth.open > 0.1) drawTeeth(ctx, g, m, teeth, grit);
  ctx.restore();
  traceMouth(ctx, m);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = width;
  ctx.stroke();
}
