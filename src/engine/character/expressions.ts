// Facial expressions as numbers. L / R are SCREEN left / right. Every preset is a full set of parameters, so blending
// two expressions is a simple interpolation: a face never jumps from one emotion to the next.

import type { Emotion } from '../../shared/schemas/video';
import { lerp } from '../core/math';

export interface FaceParams {
  /** -1 (lowered) .. 1 (raised). */
  browRaiseL: number;
  browRaiseR: number;
  /** -1 angry (inner end down) .. 1 worried (inner end up). */
  browAngleL: number;
  browAngleR: number;
  /** 0 closed .. 1 normal .. 1.3 wide. */
  eyeOpenL: number;
  eyeOpenR: number;
  /** Lower lid raised (smiling eyes, suspicion), 0..1. */
  squintL: number;
  squintR: number;
  /** Gaze, -1..1 (x: screen right, y: down). */
  lookX: number;
  lookY: number;
  /** Pupil size factor. */
  pupil: number;
  /** -1 frown .. 1 big smile. */
  smile: number;
  /** Mouth opening when not speaking (shock, laugh). */
  mouthOpen: number;
  mouthWidth: number;
  /** Teeth shown whatever is being said (grin, grimace); > 0.5 with a frown = clenched teeth. */
  teeth: number;
  /** Asymmetric smile: > 0 the screen-right corner goes up. */
  smirk: number;
  blush: number;
  /** Head roll (radians, > 0 tilts towards screen right). */
  tilt: number;
  /** Head turn (radians, > 0 the face turns towards screen right). */
  yaw: number;
  /** Head nod (radians, > 0 chin down). */
  pitch: number;
  /** Towards the camera (scale delta). */
  lean: number;
  /** Shoulders raised (shrug, fear), 0..1. */
  shoulders: number;
}

export const NEUTRAL: FaceParams = {
  browRaiseL: 0,
  browRaiseR: 0,
  browAngleL: 0,
  browAngleR: 0,
  eyeOpenL: 1,
  eyeOpenR: 1,
  squintL: 0,
  squintR: 0,
  lookX: 0,
  lookY: 0,
  pupil: 1,
  smile: 0.12,
  mouthOpen: 0,
  mouthWidth: 1,
  teeth: 0,
  smirk: 0,
  blush: 0,
  tilt: 0,
  yaw: 0,
  pitch: 0,
  lean: 0,
  shoulders: 0,
};

const preset = (p: Partial<FaceParams>): FaceParams => ({ ...NEUTRAL, ...p });

export const EXPRESSIONS: Record<Emotion, FaceParams> = {
  neutral: NEUTRAL,
  happy: preset({
    smile: 0.75,
    squintL: 0.35,
    squintR: 0.35,
    browRaiseL: 0.2,
    browRaiseR: 0.2,
    blush: 0.3,
    tilt: 0.03,
  }),
  laugh: preset({
    smile: 1,
    mouthOpen: 0.75,
    teeth: 0.6,
    squintL: 0.8,
    squintR: 0.8,
    eyeOpenL: 0.45,
    eyeOpenR: 0.45,
    browRaiseL: 0.35,
    browRaiseR: 0.35,
    pitch: -0.1,
    blush: 0.55,
    tilt: -0.06,
  }),
  smug: preset({
    smile: 0.45,
    smirk: 0.65,
    eyeOpenL: 0.68,
    eyeOpenR: 0.68,
    browRaiseL: 0.45,
    browRaiseR: -0.05,
    tilt: 0.08,
    pitch: -0.05,
    lookX: -0.1,
  }),
  skeptical: preset({
    browRaiseL: 0.75,
    browRaiseR: -0.35,
    browAngleR: -0.35,
    eyeOpenR: 0.72,
    squintR: 0.3,
    smile: -0.12,
    smirk: -0.35,
    mouthWidth: 0.85,
    lookX: 0.15,
    tilt: -0.06,
  }),
  shocked: preset({
    browRaiseL: 1,
    browRaiseR: 1,
    browAngleL: 0.3,
    browAngleR: 0.3,
    eyeOpenL: 1.3,
    eyeOpenR: 1.3,
    pupil: 0.5,
    smile: -0.15,
    mouthOpen: 0.9,
    mouthWidth: 0.78,
    lean: -0.04,
    shoulders: 0.35,
  }),
  scared: preset({
    browRaiseL: 0.85,
    browRaiseR: 0.85,
    browAngleL: 0.85,
    browAngleR: 0.85,
    eyeOpenL: 1.22,
    eyeOpenR: 1.22,
    pupil: 0.52,
    smile: -0.45,
    mouthOpen: 0.34,
    teeth: 0.7,
    mouthWidth: 1.15,
    shoulders: 0.6,
    lean: -0.03,
  }),
  angry: preset({
    browRaiseL: -0.5,
    browRaiseR: -0.5,
    browAngleL: -1,
    browAngleR: -1,
    eyeOpenL: 0.9,
    eyeOpenR: 0.9,
    squintL: 0.3,
    squintR: 0.3,
    smile: -0.6,
    mouthWidth: 1.1,
    mouthOpen: 0.3,
    teeth: 1,
    lean: 0.05,
    pitch: 0.06,
  }),
  annoyed: preset({
    browRaiseL: -0.2,
    browRaiseR: 0.1,
    browAngleL: -0.45,
    browAngleR: -0.3,
    eyeOpenL: 0.62,
    eyeOpenR: 0.62,
    smile: -0.32,
    smirk: -0.25,
    lookX: 0.35,
    tilt: -0.05,
  }),
  sad: preset({
    browRaiseL: 0.2,
    browRaiseR: 0.2,
    browAngleL: 0.95,
    browAngleR: 0.95,
    eyeOpenL: 0.85,
    eyeOpenR: 0.85,
    pupil: 1.12,
    smile: -0.62,
    mouthWidth: 0.85,
    lookY: 0.35,
    pitch: 0.09,
    shoulders: -0.2,
  }),
  confused: preset({
    browRaiseL: 0.75,
    browRaiseR: -0.25,
    browAngleR: -0.3,
    smirk: 0.3,
    smile: -0.08,
    mouthWidth: 0.78,
    tilt: 0.14,
    lookX: -0.2,
    lookY: -0.15,
  }),
  thinking: preset({
    browRaiseL: 0.45,
    browRaiseR: 0.05,
    lookX: 0.55,
    lookY: -0.6,
    smirk: 0.3,
    smile: 0.05,
    mouthWidth: 0.8,
    tilt: 0.07,
    yaw: 0.08,
  }),
  excited: preset({
    smile: 0.92,
    mouthOpen: 0.5,
    eyeOpenL: 1.15,
    eyeOpenR: 1.15,
    browRaiseL: 0.6,
    browRaiseR: 0.6,
    pupil: 1.15,
    teeth: 0.5,
    lean: 0.05,
    blush: 0.4,
  }),
  disgusted: preset({
    browRaiseL: -0.3,
    browRaiseR: 0.2,
    browAngleL: -0.5,
    squintL: 0.65,
    squintR: 0.4,
    eyeOpenL: 0.7,
    smile: -0.42,
    smirk: -0.6,
    mouthOpen: 0.18,
    teeth: 0.75,
    pitch: -0.05,
    lean: -0.03,
    yaw: -0.08,
  }),
  cringe: preset({
    squintL: 0.85,
    squintR: 0.85,
    eyeOpenL: 0.45,
    eyeOpenR: 0.45,
    browAngleL: 0.5,
    browAngleR: 0.5,
    smile: -0.3,
    mouthWidth: 1.32,
    mouthOpen: 0.3,
    teeth: 1,
    shoulders: 0.65,
    tilt: -0.1,
    lean: -0.03,
  }),
  deadpan: preset({ eyeOpenL: 0.6, eyeOpenR: 0.6, smile: 0, mouthWidth: 0.92, browRaiseL: -0.05, browRaiseR: -0.05 }),
  determined: preset({
    browRaiseL: -0.15,
    browRaiseR: -0.15,
    browAngleL: -0.45,
    browAngleR: -0.45,
    eyeOpenL: 0.98,
    eyeOpenR: 0.98,
    smile: 0.18,
    smirk: 0.22,
    lean: 0.05,
    pitch: 0.03,
  }),
  proud: preset({
    smile: 0.62,
    squintL: 0.35,
    squintR: 0.35,
    eyeOpenL: 0.8,
    eyeOpenR: 0.8,
    pitch: -0.08,
    browRaiseL: 0.15,
    browRaiseR: 0.15,
  }),
  wink: preset({ eyeOpenR: 0, squintR: 0.4, smile: 0.62, smirk: 0.45, browRaiseL: 0.3, browRaiseR: -0.2, tilt: 0.06 }),
  'side-eye': preset({
    lookX: 0.9,
    lookY: 0.05,
    eyeOpenL: 0.66,
    eyeOpenR: 0.66,
    smile: -0.08,
    browRaiseL: -0.1,
    browRaiseR: 0.12,
    yaw: -0.06,
  }),
};

const KEYS = Object.keys(NEUTRAL) as Array<keyof FaceParams>;

export function blendFace(a: FaceParams, b: FaceParams, t: number): FaceParams {
  const out = { ...a };
  for (const k of KEYS) out[k] = lerp(a[k], b[k], t);
  return out;
}

/** Adds a partial delta to a face (layers: emphasis, actions, idle motion). */
export function addFace(base: FaceParams, delta: Partial<FaceParams>, amount = 1): FaceParams {
  if (amount === 0) return base;
  const out = { ...base };
  for (const k of KEYS) {
    const d = delta[k];
    if (d !== undefined) out[k] += d * amount;
  }
  return out;
}
