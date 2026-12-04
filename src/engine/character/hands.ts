// Arms and hands for gestures. In a facecam, hands ENTER the frame from below with a little overshoot, hold with a
// slight life, and leave. The upper arm hangs along the body and the elbow sits low (outside a close frame, as on a
// phone): only the forearm rises into view. Hands are big, cartoon-proportioned, built from a palm, finger capsules
// and a thumb, outlined as one shape.

import type { Gesture } from '../../shared/schemas/video';
import { shade } from '../core/color';
import { clamp, ease, lerp } from '../core/math';
import { type BodyMotion, shoulderPoints } from './body';
import { union } from './hair';
import type { GestureState } from './pose';
import { type Colors, fillStroke, type Geometry } from './rig';

type HandKind = 'open' | 'point' | 'fist' | 'thumb' | 'count' | 'pinch' | 'phone';
type Shape = (ctx: CanvasRenderingContext2D) => void;
interface Point {
  x: number;
  y: number;
}

interface Placement {
  /** -1: screen-left hand, 1: screen-right hand. */
  side: -1 | 1;
  /** Wrist position, in head radii (head centre = 0,0). */
  x: number;
  y: number;
  /** Hand direction: 0 = fingers up, > 0 turns clockwise. */
  angle: number;
  /** Size factor (> 1: closer to the camera). */
  scale: number;
  kind: HandKind;
  /** Where the elbow is (head radii); default: low, beside the body. */
  elbow?: Point;
}

/** One hand unit (u), in head radii: a full hand is about 3.3 u from wrist to fingertip. */
const HAND_UNIT = 0.22;
/** Default elbow (x towards the hand's side), in head radii. */
const ELBOW = { x: 1.85, y: 3.5 };
const SLEEVE_WIDTH = 0.4;
/** Where hands come from when they enter (below the frame). */
const ENTRY_Y = 4.4;

const PLACEMENTS: Record<Exclude<Gesture, 'none'>, Placement[]> = {
  'point-camera': [{ side: 1, x: 1.45, y: 1.95, angle: -0.5, scale: 1.5, kind: 'point' }],
  'point-up': [{ side: 1, x: 1.5, y: 0.3, angle: 0.08, scale: 1.0, kind: 'point' }],
  'point-side': [{ side: 1, x: 1.6, y: 1.0, angle: 0.95, scale: 1.0, kind: 'point' }],
  wave: [{ side: 1, x: 1.55, y: 0.2, angle: 0.2, scale: 1.0, kind: 'open' }],
  shrug: [
    { side: -1, x: -1.8, y: 1.55, angle: -1.05, scale: 0.95, kind: 'open', elbow: { x: -1.45, y: 2.75 } },
    { side: 1, x: 1.8, y: 1.55, angle: 1.05, scale: 0.95, kind: 'open', elbow: { x: 1.45, y: 2.75 } },
  ],
  facepalm: [{ side: 1, x: 0.38, y: 0.62, angle: -0.32, scale: 1.12, kind: 'open' }],
  thinking: [{ side: 1, x: 0.36, y: 1.68, angle: -0.25, scale: 0.95, kind: 'point' }],
  count: [{ side: 1, x: 1.5, y: 0.6, angle: 0.06, scale: 1.0, kind: 'count' }],
  'thumbs-up': [{ side: 1, x: 1.45, y: 0.9, angle: 0, scale: 1.1, kind: 'thumb' }],
  'thumbs-down': [{ side: 1, x: 1.3, y: 0.8, angle: Math.PI + 0.35, scale: 1.1, kind: 'thumb' }],
  'hands-cheeks': [
    { side: -1, x: -0.78, y: 1.2, angle: 0.22, scale: 1.0, kind: 'open' },
    { side: 1, x: 0.78, y: 1.2, angle: -0.22, scale: 1.0, kind: 'open' },
  ],
  stop: [{ side: 1, x: 1.2, y: 1.6, angle: -0.06, scale: 1.4, kind: 'open' }],
  phone: [{ side: 1, x: 1.4, y: 1.3, angle: -0.12, scale: 1.05, kind: 'phone' }],
  'chef-kiss': [{ side: 1, x: 0.22, y: 1.25, angle: -0.2, scale: 0.95, kind: 'pinch' }],
};

/** A capsule from (x, y) going in direction `angle` (0 = up) for `length`. */
function capsule(x: number, y: number, angle: number, length: number, w: number): Shape {
  return (ctx) => {
    const dx = Math.sin(angle) * length;
    const dy = -Math.cos(angle) * length;
    const nx = Math.cos(angle) * (w / 2);
    const ny = Math.sin(angle) * (w / 2);
    ctx.moveTo(x - nx, y - ny);
    ctx.lineTo(x - nx + dx, y - ny + dy);
    ctx.arc(x + dx, y + dy, w / 2, angle + Math.PI, angle, false);
    ctx.lineTo(x + nx, y + ny);
    ctx.arc(x, y, w / 2, angle, angle + Math.PI, false);
    ctx.closePath();
  };
}

/** A capsule between two points. */
function segment(a: Point, b: Point, w: number): Shape {
  const angle = Math.atan2(b.x - a.x, -(b.y - a.y));
  return capsule(a.x, a.y, angle, Math.hypot(b.x - a.x, b.y - a.y), w);
}

// Fingers, from the thumb side (index) to the little finger, in hand units.
const FINGER_X = [-0.66, -0.22, 0.22, 0.64];
const FINGER_LENGTH = [1.5, 1.66, 1.52, 1.18];
const FINGER_FAN = [-0.1, -0.03, 0.04, 0.12];
const FINGER_WIDTH = 0.6;
const PALM_TOP = -1.9;

function extendedFingers(kind: HandKind, count: number): boolean[] {
  switch (kind) {
    case 'open':
    case 'pinch':
      return [true, true, true, true];
    case 'point':
      return [true, false, false, false];
    case 'count':
      return [count >= 1, count >= 2, count >= 3, count >= 4];
    default:
      return [false, false, false, false];
  }
}

function drawPhone(
  ctx: CanvasRenderingContext2D,
  u: number,
  c: Colors,
  width: number,
  screen?: CanvasImageSource,
): void {
  const w = 2.7 * u;
  const h = 5.0 * u;
  const x = -w / 2 + 0.2 * u;
  const y = -h - 0.4 * u;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 0.45 * u);
  fillStroke(ctx, '#17141f', c.ink, width);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 0.15 * u, y + 0.15 * u, w - 0.3 * u, h - 0.3 * u, 0.32 * u);
  ctx.clip();
  if (screen) {
    ctx.drawImage(screen, x + 0.15 * u, y + 0.15 * u, w - 0.3 * u, h - 0.3 * u);
  } else {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, shade(c.outfit, 0.25));
    grad.addColorStop(1, shade(c.outfit, -0.2));
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.roundRect(x + 0.4 * u, y + (0.9 + i * 0.9) * u, (w - 0.8 * u) * (i === 0 ? 0.7 : 1), 0.48 * u, 0.16 * u);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The phone is held from behind: palm, then the phone, then the fingers wrapped over its edge. */
function drawPhoneHand(
  ctx: CanvasRenderingContext2D,
  u: number,
  c: Colors,
  width: number,
  screen?: CanvasImageSource,
): void {
  const palm: Shape = (cx) => cx.roundRect(-1.05 * u, -2.0 * u, 2.1 * u, 2.05 * u, 0.8 * u);
  union(ctx, [palm], c.skin, c.ink, width);
  drawPhone(ctx, u, c, width, screen);
  union(
    ctx,
    [
      capsule(-1.25 * u, -0.9 * u, 0.5, 1.2 * u, 0.62 * u),
      capsule(1.45 * u, -1.7 * u, -0.35, 0.6 * u, 0.58 * u),
      capsule(1.45 * u, -2.65 * u, -0.35, 0.55 * u, 0.56 * u),
    ],
    c.skin,
    c.ink,
    width,
  );
}

function handShapes(p: Placement, ext: boolean[], count: number, u: number): Shape[] {
  const shapes: Shape[] = [(cx) => cx.roundRect(-1.05 * u, -2.0 * u, 2.1 * u, 2.05 * u, 0.8 * u)];
  ext.forEach((on, i) => {
    const fx = (FINGER_X[i] ?? 0) * u;
    if (on) {
      const converge = p.kind === 'pinch' ? -(FINGER_X[i] ?? 0) * 0.38 : 0;
      const length = (p.kind === 'pinch' ? 1.25 : (FINGER_LENGTH[i] ?? 1.4)) * u;
      shapes.push(capsule(fx, PALM_TOP * u + 0.25 * u, (FINGER_FAN[i] ?? 0) + converge, length, FINGER_WIDTH * u));
    } else {
      // Folded finger: a knuckle bump on top of the palm.
      shapes.push(capsule(fx, PALM_TOP * u + 0.1 * u, 0, 0.32 * u, FINGER_WIDTH * u * 1.02));
    }
  });
  const thumbOut = p.kind === 'open' || (p.kind === 'count' && count >= 5) || p.kind === 'pinch';
  if (p.kind === 'thumb') shapes.push(capsule(-0.5 * u, -1.75 * u, -0.05, 1.55 * u, 0.7 * u));
  else if (thumbOut) shapes.push(capsule(-1.0 * u, -0.75 * u, p.kind === 'pinch' ? 0.3 : -0.95, 1.2 * u, 0.62 * u));
  else shapes.push(capsule(-1.0 * u, -0.7 * u, 1.15, 1.25 * u, 0.6 * u));
  return shapes;
}

/** Ink lines between extended fingers and on folded knuckles: without them the hand reads as a mitten. */
function drawFingerLines(ctx: CanvasRenderingContext2D, ext: boolean[], u: number, c: Colors, width: number): void {
  ctx.strokeStyle = c.ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = width * 0.8;
  for (let i = 0; i < 3; i++) {
    const a = FINGER_X[i] ?? 0;
    const b = FINGER_X[i + 1] ?? 0;
    const x = ((a + b) / 2) * u;
    const both = ext[i] && ext[i + 1];
    const top = both ? PALM_TOP * u - 0.55 * u : PALM_TOP * u - 0.12 * u;
    ctx.beginPath();
    ctx.moveTo(x, PALM_TOP * u + 0.35 * u);
    ctx.lineTo(x, top);
    ctx.stroke();
  }
  ctx.strokeStyle = shade(c.skin, -0.28);
  ctx.lineWidth = width * 0.6;
  ext.forEach((on, i) => {
    if (on) return;
    const x = (FINGER_X[i] ?? 0) * u;
    ctx.beginPath();
    ctx.arc(x, PALM_TOP * u + 0.2 * u, FINGER_WIDTH * u * 0.32, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  });
}

function drawHand(
  ctx: CanvasRenderingContext2D,
  p: Placement,
  count: number,
  u: number,
  c: Colors,
  width: number,
  screen?: CanvasImageSource,
): void {
  if (p.kind === 'phone') {
    drawPhoneHand(ctx, u, c, width, screen);
    return;
  }
  const ext = extendedFingers(p.kind, count);
  union(ctx, handShapes(p, ext, count, u), c.skin, c.ink, width);
  drawFingerLines(ctx, ext, u, c, width);
}

function drawArm(
  ctx: CanvasRenderingContext2D,
  shoulder: Point,
  elbow: Point,
  wrist: Point,
  sleeve: string,
  c: Colors,
  g: Geometry,
  width: number,
): void {
  const R = g.R;
  const w = SLEEVE_WIDTH * R;
  union(ctx, [segment(shoulder, elbow, w * 1.08), segment(elbow, wrist, w)], sleeve, c.ink, width);
  // Cuff: a darker band just before the wrist.
  const len = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y) || 1;
  const ux = (wrist.x - elbow.x) / len;
  const uy = (wrist.y - elbow.y) / len;
  const cuff = { x: wrist.x - ux * 0.12 * R, y: wrist.y - uy * 0.12 * R };
  ctx.beginPath();
  segment(cuff, wrist, w * 0.98)(ctx);
  fillStroke(ctx, shade(sleeve, -0.18), c.ink, width * 0.8);
}

export interface GestureStyle {
  colors: Colors;
  sleeve: string;
  width: number;
  screen?: CanvasImageSource;
}

export function drawGestures(
  ctx: CanvasRenderingContext2D,
  gestures: readonly GestureState[],
  g: Geometry,
  m: BodyMotion,
  style: GestureStyle,
): void {
  const R = g.R;
  const shoulders = shoulderPoints(g, m);
  const { colors: c, width } = style;
  for (const gesture of gestures) {
    if (gesture.kind === 'none') continue;
    for (const p of PLACEMENTS[gesture.kind]) {
      const k = ease.outBack(clamp(gesture.amount), 1.4);
      const wave = gesture.kind === 'wave' ? Math.sin(gesture.time * 10) * 0.3 : 0;
      const life = Math.sin(gesture.time * 2.3 + p.side) * 0.02;
      // The whole forearm slides up from below the frame.
      const rise = (1 - k) * (ENTRY_Y - p.y) * R;
      const wrist = { x: lerp((p.x + p.side * 0.35) * R, p.x * R, k), y: (p.y + life) * R + rise };
      const target = p.elbow ?? { x: p.side * ELBOW.x, y: ELBOW.y };
      const elbow = { x: target.x * R, y: target.y * R + rise };
      const angle = lerp(p.angle + p.side * 0.7, p.angle, k) + wave + life;
      const shoulder = p.side < 0 ? shoulders.left : shoulders.right;
      drawArm(ctx, shoulder, elbow, wrist, style.sleeve, c, g, width);
      ctx.save();
      ctx.translate(wrist.x, wrist.y);
      ctx.rotate(angle);
      if (p.side < 0) ctx.scale(-1, 1);
      drawHand(ctx, p, gesture.count, HAND_UNIT * R * p.scale, c, width, style.screen);
      ctx.restore();
    }
  }
}
