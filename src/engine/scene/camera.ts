// The virtual camera: where the mascot's head sits in the frame and how big it is. A hard cut on every line (the jump
// cut grammar of facecam videos), a settle after each cut, quick zoom punches on stressed words, shakes on shocks and
// a faint handheld drift so the frame never looks frozen.

import type { Shot } from '../../shared/schemas/video';
import { HEAD_R } from '../character/rig';
import { clamp, ease, envelope, wobble } from '../core/math';
import { CHIN_LIMIT } from '../frame';
import { lineAt } from '../timeline/compile';
import type { Timeline } from '../timeline/types';
import { overlayHeight, overlayLayout, TOP_BOX } from './layout';

export interface Camera {
  /** Head centre in frame pixels. */
  x: number;
  y: number;
  /** Mascot scale (1 = head radius 190 px). */
  scale: number;
  rotation: number;
  /** Zoom of the background (moves less than the subject: parallax). */
  backgroundScale: number;
  backgroundX: number;
  backgroundY: number;
}

interface Framing {
  scale: number;
  /** Head centre. x a little left of centre (away from the button column), y keeps the chin above the captions. */
  x: number;
  y: number;
}

/** A facecam face is BIG: from 40 % of the width (wide) to 75 % (extreme). Every chin stays above CHIN_LIMIT. */
const FRAMING: Record<Shot, Framing> = {
  wide: { scale: 1.15, x: 520, y: 960 },
  medium: { scale: 1.4, x: 512, y: 920 },
  close: { scale: 1.7, x: 502, y: 870 },
  extreme: { scale: 2.05, x: 488, y: 800 },
};
/** Under an insert, the mascot is as big as fits between the insert and the captions (in head radii: hair, chin). */
const UNDER_INSERT = { gap: 24, hair: 1.4, chin: 1.08, minScale: 0.8, maxScale: 1.5, x: 515, chinMargin: 15 };

function underInsert(insertHeight: number): Framing {
  const top = TOP_BOX.y + insertHeight + UNDER_INSERT.gap;
  const bottom = CHIN_LIMIT - UNDER_INSERT.chinMargin;
  const span = (UNDER_INSERT.hair + UNDER_INSERT.chin) * HEAD_R;
  const scale = clamp((bottom - top) / span, UNDER_INSERT.minScale, UNDER_INSERT.maxScale);
  return { scale, x: UNDER_INSERT.x, y: bottom - UNDER_INSERT.chin * HEAD_R * scale };
}
const SETTLE = { duration: 0.35, amount: 0.045 };
const PUNCH = { attack: 0.06, release: 0.22 };
const SHAKE = { decay: 7, frequency: 46, pixels: 26, rotation: 0.035 };
const HANDHELD = { pixels: 3.5, rotation: 0.0035, speed: 0.32 };
const PARALLAX = 0.18;

function framing(timeline: Timeline, index: number): Framing {
  const line = timeline.lines[index];
  if (line?.overlay && overlayLayout(line.overlay) === 'top') return underInsert(overlayHeight(line.overlay));
  return FRAMING[line?.shot ?? 'medium'];
}

function punchAt(timeline: Timeline, t: number): number {
  let amount = 0;
  for (const p of timeline.punches) {
    if (t < p.start - PUNCH.attack || t > p.end + PUNCH.release) continue;
    amount = Math.max(amount, p.amount * envelope(t, p.start - PUNCH.attack, p.end, PUNCH.attack, PUNCH.release));
  }
  return amount;
}

function shakeAt(timeline: Timeline, t: number): { x: number; rotation: number } {
  let x = 0;
  let rotation = 0;
  for (const s of timeline.shakes) {
    const dt = t - s.at;
    if (dt < 0 || dt > 1) continue;
    const k = s.strength * Math.exp(-dt * SHAKE.decay);
    x += Math.sin(dt * SHAKE.frequency) * k * SHAKE.pixels;
    rotation += Math.sin(dt * SHAKE.frequency * 0.8 + 1) * k * SHAKE.rotation;
  }
  return { x, rotation };
}

export function cameraAt(timeline: Timeline, t: number): Camera {
  const index = lineAt(timeline, t);
  const line = timeline.lines[index];
  const frame = framing(timeline, index);
  const sinceCut = line ? t - line.start : t;
  const settle = sinceCut >= 0 && sinceCut < SETTLE.duration ? 1 - ease.outCubic(sinceCut / SETTLE.duration) : 0;
  const zoom = 1 + punchAt(timeline, t) + settle * SETTLE.amount;
  const shake = shakeAt(timeline, t);
  const driftX = wobble(timeline.seed + 101, t, HANDHELD.speed) * HANDHELD.pixels;
  const driftY = wobble(timeline.seed + 202, t, HANDHELD.speed) * HANDHELD.pixels;
  const scale = frame.scale * zoom;
  return {
    x: frame.x + driftX + shake.x,
    y: frame.y + driftY,
    scale,
    rotation: wobble(timeline.seed + 303, t, HANDHELD.speed * 0.8) * HANDHELD.rotation + shake.rotation,
    backgroundScale: 1 + clamp(zoom - 1, 0, 0.5) * PARALLAX,
    backgroundX: (driftX + shake.x) * PARALLAX,
    backgroundY: driftY * PARALLAX,
  };
}
