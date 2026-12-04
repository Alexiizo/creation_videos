// Mouth shapes per viseme, blended across boundaries (coarticulation) so the lips flow instead of flickering.

import { clamp, lerp, smoothstep } from '../core/math';
import type { TimedViseme, Viseme } from '../timeline/visemes';

export interface MouthShape {
  open: number;
  width: number;
  round: number;
  teeth: number;
  tongue: number;
  press: number;
}

export const REST: MouthShape = { open: 0, width: 1, round: 0, teeth: 0, tongue: 0, press: 0 };

export const VISEME_SHAPES: Record<Viseme, MouthShape> = {
  X: REST,
  MBP: { open: 0, width: 0.9, round: 0, teeth: 0, tongue: 0, press: 1 },
  A: { open: 0.92, width: 1.06, round: 0, teeth: 0.6, tongue: 0.6, press: 0 },
  E: { open: 0.52, width: 1.18, round: 0, teeth: 0.8, tongue: 0.2, press: 0 },
  I: { open: 0.3, width: 1.24, round: 0, teeth: 1, tongue: 0, press: 0 },
  O: { open: 0.68, width: 0.72, round: 0.85, teeth: 0.2, tongue: 0.3, press: 0 },
  U: { open: 0.34, width: 0.56, round: 1, teeth: 0, tongue: 0, press: 0 },
  FV: { open: 0.16, width: 1.02, round: 0, teeth: 1, tongue: 0, press: 0.4 },
  L: { open: 0.42, width: 1, round: 0, teeth: 0.7, tongue: 1, press: 0 },
  S: { open: 0.2, width: 1.14, round: 0, teeth: 1, tongue: 0, press: 0 },
  K: { open: 0.44, width: 0.98, round: 0.1, teeth: 0.5, tongue: 0.3, press: 0 },
};

function mixShape(a: MouthShape, b: MouthShape, t: number): MouthShape {
  return {
    open: lerp(a.open, b.open, t),
    width: lerp(a.width, b.width, t),
    round: lerp(a.round, b.round, t),
    teeth: lerp(a.teeth, b.teeth, t),
    tongue: lerp(a.tongue, b.tongue, t),
    press: lerp(a.press, b.press, t),
  };
}

/** Index of the last viseme starting at or before t (binary search), -1 if none. */
function find(visemes: readonly TimedViseme[], t: number): number {
  let lo = 0;
  let hi = visemes.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = visemes[mid];
    if (v && v.start <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

const BLEND = 0.045;

/** The mouth at time t, and how much the character is speaking (0..1). */
export function mouthAt(visemes: readonly TimedViseme[], t: number): { shape: MouthShape; talking: number } {
  const i = find(visemes, t + BLEND);
  if (i < 0) return { shape: REST, talking: 0 };
  const cur = visemes[i];
  if (!cur) return { shape: REST, talking: 0 };
  const prev = visemes[i - 1];
  const curShape = VISEME_SHAPES[cur.viseme];
  // Before the current segment really starts: blend from the previous shape (or rest).
  const from = prev && cur.start - prev.end < 0.08 ? VISEME_SHAPES[prev.viseme] : REST;
  let shape = mixShape(from, curShape, smoothstep(cur.start - BLEND, cur.start + BLEND, t));
  // After the segment ends: relax to rest if nothing follows soon.
  const next = visemes[i + 1];
  if (t > cur.end - BLEND && (!next || next.start - cur.end > 0.08)) {
    shape = mixShape(shape, REST, smoothstep(cur.end - BLEND, cur.end + 0.08, t));
  }
  const talking = clamp(1 - smoothstep(cur.end, cur.end + 0.2, t));
  return { shape, talking: cur.viseme === 'X' ? talking * 0.3 : talking };
}

/** Loudness (0..1) of the real voice at t, if known: louder → wider mouth. */
export function loudnessAt(loudness: { fps: number; values: number[] } | undefined, t: number): number | undefined {
  if (!loudness || loudness.values.length === 0) return undefined;
  const x = t * loudness.fps;
  const i = Math.floor(x);
  const a = loudness.values[clamp(i, 0, loudness.values.length - 1)] ?? 0;
  const b = loudness.values[clamp(i + 1, 0, loudness.values.length - 1)] ?? 0;
  return lerp(a, b, x - i);
}
