// The performance: what the mascot does at time t, as layers added on top of each other
// (emotion of the line → reactions to emphasized words → face actions → talking motion → idle life → gestures).
// Everything is a pure function of t, so any frame can be rendered alone, in any order, by any worker.

import type { Effect, FaceAction, Gesture } from '../../shared/schemas/video';
import { bump, clamp, ease, envelope, lerp, prng, smoothstep, TAU, wobble } from '../core/math';
import { lineAt } from '../timeline/compile';
import type { TimedLine, Timeline } from '../timeline/types';
import { addFace, blendFace, EXPRESSIONS, type FaceParams } from './expressions';
import { loudnessAt, type MouthShape, mouthAt } from './mouth';

export interface GestureState {
  kind: Gesture;
  /** 0 (out of frame) .. 1 (in place). */
  amount: number;
  /** Seconds since the gesture started (for its own motion: wave, count). */
  time: number;
  count: number;
}

export interface EffectState {
  kind: Effect;
  amount: number;
  time: number;
}

export interface Pose {
  face: FaceParams;
  /** 0 open .. 1 closed (blinks). */
  blink: number;
  mouth: MouthShape;
  talking: number;
  /** Vertical head bounce (in head radii). */
  bob: number;
  /** Breathing phase, -1..1. */
  breath: number;
  /** Secondary motion of hair and loose parts (radians). */
  sway: number;
  gestures: GestureState[];
  effects: EffectState[];
}

// ---------------------------------------------------------------- blinks and gaze

const blinkCache = new Map<string, number[]>();

/** Blink times for a whole video (seeded): irregular, sometimes double, plus a blink on most emotion changes. */
function blinkTimes(timeline: Timeline): number[] {
  const key = `${timeline.seed}:${timeline.duration.toFixed(2)}:${timeline.lines.length}`;
  const cached = blinkCache.get(key);
  if (cached) return cached;
  const r = prng(timeline.seed ^ 0xb1ade);
  const out: number[] = [];
  let t = 0.7 + r() * 1.3;
  while (t < timeline.duration + 2) {
    out.push(t);
    if (r() < 0.12) out.push(t + 0.26);
    // ~14 blinks a minute: a cartoon face blinks less than a real one, and a closed eye hides the expression.
    t += 2.8 + r() * 3.2;
  }
  for (const line of timeline.lines) {
    const prev = timeline.lines[line.index - 1];
    if (prev && prev.emotion !== line.emotion && r() < 0.55) out.push(line.start - 0.06);
  }
  out.sort((a, b) => a - b);
  if (blinkCache.size > 64) blinkCache.clear();
  blinkCache.set(key, out);
  return out;
}

/** Lid closure d seconds after a blink started: fast close, short hold, slower open. */
function blinkClosure(d: number): number {
  if (d < 0 || d > 0.2) return 0;
  if (d < 0.06) return d / 0.06;
  if (d < 0.09) return 1;
  return 1 - (d - 0.09) / 0.11;
}

function blinkAt(timeline: Timeline, t: number): number {
  let v = 0;
  for (const b of blinkTimes(timeline)) {
    if (b > t + 0.01) break;
    v = Math.max(v, clamp(blinkClosure(t - b)));
  }
  return v;
}

/** Small gaze jumps (saccades), held between jumps: eyes are never frozen, never floaty. */
function saccade(seed: number, t: number): { x: number; y: number } {
  const period = 1.25;
  const k = Math.floor(t / period);
  const local = t - k * period;
  const target = (n: number): { x: number; y: number } => {
    const r = prng(seed + n * 131);
    const jitter = r() * 0.5;
    return { x: (r() - 0.5) * 0.16 * (1 + jitter), y: (r() - 0.5) * 0.1 };
  };
  const a = target(k - 1);
  const b = target(k);
  const at = prng(seed + k * 131)() * 0.6;
  const m = smoothstep(at, at + 0.06, local);
  return { x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m };
}

// ---------------------------------------------------------------- face actions and gesture faces

function actionDelta(action: FaceAction, d: number): Partial<FaceParams> {
  switch (action) {
    case 'eye-roll': {
      const p = clamp(d / 0.75);
      const a = bump(d, 0.38, 0.8);
      return {
        lookY: -1.1 * a,
        lookX: Math.sin(p * Math.PI * 1.2 - 0.6) * 0.7 * a,
        eyeOpenL: -0.1 * a,
        eyeOpenR: -0.1 * a,
        browRaiseL: 0.35 * a,
        browRaiseR: 0.35 * a,
        tilt: 0.08 * a,
      };
    }
    case 'nod':
      return { pitch: 0.14 * (bump(d, 0.18, 0.3) + bump(d, 0.48, 0.3)) };
    case 'head-shake':
      return { yaw: d < 0.85 ? Math.sin((d / 0.85) * TAU * 2) * 0.17 * (1 - d / 0.85) : 0 };
    case 'double-take': {
      const a = bump(d, 0.12, 0.22);
      const b = envelope(d, 0.3, 0.8, 0.08, 0.25);
      return {
        yaw: 0.22 * a,
        eyeOpenL: 0.3 * b,
        eyeOpenR: 0.3 * b,
        browRaiseL: 0.8 * b,
        browRaiseR: 0.8 * b,
        pupil: -0.3 * b,
      };
    }
    case 'gasp': {
      const a = envelope(d, 0, 0.45, 0.08, 0.3);
      return {
        mouthOpen: 0.7 * a,
        shoulders: 0.4 * a,
        browRaiseL: 0.9 * a,
        browRaiseR: 0.9 * a,
        eyeOpenL: 0.25 * a,
        eyeOpenR: 0.25 * a,
        lean: -0.03 * a,
      };
    }
    case 'sigh': {
      const a = envelope(d, 0.05, 0.9, 0.3, 0.4);
      return { shoulders: -0.35 * a, eyeOpenL: -0.35 * a, eyeOpenR: -0.35 * a, pitch: 0.08 * a, smile: -0.15 * a };
    }
  }
}

/** Faces that go with a gesture (a hand over the face closes the eyes, a hand under the chin looks away…). */
const GESTURE_FACE: Partial<Record<Gesture, Partial<FaceParams>>> = {
  facepalm: { eyeOpenL: -0.85, eyeOpenR: -0.85, smile: -0.3, pitch: 0.12, tilt: 0.1 },
  thinking: { lookX: 0.45, lookY: -0.55, smirk: 0.2, tilt: 0.05 },
  'hands-cheeks': { eyeOpenL: 0.25, eyeOpenR: 0.25, mouthOpen: 0.55, browRaiseL: 0.7, browRaiseR: 0.7, pupil: -0.3 },
  shrug: { shoulders: 0.85, browRaiseL: 0.55, browRaiseR: 0.55, smile: -0.1, tilt: 0.1 },
  'chef-kiss': { eyeOpenL: -0.9, eyeOpenR: -0.9, smile: 0.3, mouthWidth: -0.4 },
  'point-up': { lookX: 0.35, lookY: -0.45 },
  'point-camera': { lean: 0.04 },
};

/** Gestures that stay up until the end of the video when they close it (the call to action). */
const HELD_TO_END: ReadonlySet<Gesture> = new Set(['point-up']);

// ---------------------------------------------------------------- layers

/** The new emotion starts slightly BEFORE the words (anticipation) and settles quickly. */
function emotionLayer(line: TimedLine | undefined, previous: TimedLine | undefined, t: number): FaceParams {
  const current = EXPRESSIONS[line?.emotion ?? 'neutral'];
  if (!line || !previous) return current;
  return blendFace(EXPRESSIONS[previous.emotion], current, ease.inOutCubic((t - (line.start - 0.16)) / 0.26));
}

/** Reactions to the words: emphasized words, the end of a question, the line's face action. */
function wordsLayer(face: FaceParams, timeline: Timeline, line: TimedLine, t: number): FaceParams {
  let out = face;
  for (let k = line.firstWord; k <= line.lastWord; k++) {
    const w = timeline.words[k];
    if (!w?.emphasis) continue;
    out = addFace(
      out,
      { browRaiseL: 0.38, browRaiseR: 0.38, pitch: -0.06, lean: 0.035, eyeOpenL: 0.12, eyeOpenR: 0.12 },
      bump(t, w.start + 0.06, 0.42),
    );
    out = addFace(out, { pitch: 0.07 }, bump(t, w.start + 0.3, 0.3));
  }
  if (line.question) {
    const amount = smoothstep(line.end - 0.7, line.end - 0.2, t) * (1 - smoothstep(line.next, line.next + 0.2, t));
    out = addFace(out, { tilt: 0.09, browRaiseL: 0.3, browRaiseR: 0.18 }, amount);
  }
  if (line.action) out = addFace(out, actionDelta(line.action, t - line.start + 0.05));
  return out;
}

/** While talking, the head bounces on each word, alternating sides. */
function talkingMotion(timeline: Timeline, line: TimedLine | undefined, t: number): { nod: number; turn: number } {
  let nod = 0;
  let turn = 0;
  if (!line) return { nod, turn };
  for (let k = line.firstWord; k <= line.lastWord; k++) {
    const w = timeline.words[k];
    if (!w) continue;
    const b = bump(t, w.start + 0.04, 0.26);
    nod += b * 0.022;
    turn += b * 0.018 * (k % 2 === 0 ? 1 : -1);
  }
  return { nod, turn };
}

/** Idle life: the head never stops completely, the eyes make small jumps. */
function idleLayer(face: FaceParams, seed: number, t: number, talking: number, sway: number): FaceParams {
  const gaze = saccade(seed, t);
  return addFace(face, {
    yaw: sway * 0.04,
    pitch: wobble(seed + 12, t, 0.45) * 0.022,
    tilt: wobble(seed + 13, t, 0.38) * 0.022,
    lookX: gaze.x * (1 - talking * 0.5),
    lookY: gaze.y * (1 - talking * 0.5),
  });
}

/** Gestures of the current lines (the call to action stays up to the end) and the faces that go with them. */
function gesturesLayer(
  timeline: Timeline,
  t: number,
  face: FaceParams,
): { gestures: GestureState[]; face: FaceParams } {
  const gestures: GestureState[] = [];
  let out = face;
  const lastIndex = timeline.lines.length - 1;
  for (const l of timeline.lines) {
    if (l.gesture === 'none') continue;
    const held = HELD_TO_END.has(l.gesture) && l.index === lastIndex;
    const start = l.start - 0.18;
    const end = held ? timeline.duration + 1 : Math.max(l.end + 0.1, l.start + 0.9);
    const amount = envelope(t, start, end, 0.32, 0.26);
    if (amount <= 0) continue;
    gestures.push({ kind: l.gesture, amount, time: t - start, count: l.count });
    const extra = GESTURE_FACE[l.gesture];
    if (extra) out = addFace(out, extra, ease.outCubic(amount));
  }
  return { gestures, face: out };
}

/** Emotion effects (sweat drop, sparkles…) live during their line. */
function effectsLayer(timeline: Timeline, t: number): EffectState[] {
  const effects: EffectState[] = [];
  for (const l of timeline.lines) {
    if (l.effects.length === 0) continue;
    const amount = envelope(t, l.start - 0.05, l.next, 0.18, 0.2);
    if (amount <= 0) continue;
    for (const kind of l.effects) effects.push({ kind, amount, time: t - l.start });
  }
  return effects;
}

/** The viseme while speaking, the emotion's mouth otherwise; a real voice's loudness scales the opening. */
function mouthLayer(shape: MouthShape, talking: number, timeline: Timeline, t: number, face: FaceParams): MouthShape {
  const loud = loudnessAt(timeline.loudness, t);
  const loudFactor = loud === undefined ? 1 : 0.55 + 0.75 * clamp(loud * 1.6);
  return {
    ...shape,
    open: Math.max(shape.open * loudFactor * talking + face.mouthOpen * (1 - talking * 0.7), 0),
    width: lerp(face.mouthWidth, shape.width * (0.75 + 0.25 * face.mouthWidth), talking),
  };
}

export function computePose(timeline: Timeline, t: number): Pose {
  const seed = timeline.seed;
  const index = lineAt(timeline, t);
  const line = timeline.lines[index];
  const { shape, talking } = mouthAt(timeline.visemes, t);
  let face = emotionLayer(line, timeline.lines[index - 1], t);
  if (line) face = wordsLayer(face, timeline, line, t);
  const motion = talkingMotion(timeline, line, t);
  face = addFace(face, { pitch: motion.nod, yaw: motion.turn });
  const sway = wobble(seed + 11, t, 0.55);
  face = idleLayer(face, seed, t, talking, sway);
  const withGestures = gesturesLayer(timeline, t, face);
  const breath = Math.sin((t / 3.4) * TAU + (seed % 7));
  return {
    face: withGestures.face,
    blink: blinkAt(timeline, t),
    mouth: mouthLayer(shape, talking, timeline, t, withGestures.face),
    talking,
    bob: motion.nod * 0.6 + breath * 0.004,
    breath,
    sway: sway * 0.6 + motion.turn * 2,
    gestures: withGestures.gestures,
    effects: effectsLayer(timeline, t),
  };
}
