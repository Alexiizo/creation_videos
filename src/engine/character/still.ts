// The mascot outside of any video: one line said with an emotion and a gesture, posed through the REAL pipeline
// (script → timeline → pose → drawing). The contact sheets and the Atelier's live mascot preview both use it, so what
// they show is exactly what a video will show.

import type { Mascot } from '../../shared/schemas/mascot';
import { type Effect, type Emotion, type FaceAction, type Gesture, Video } from '../../shared/schemas/video';
import { hashString } from '../core/math';
import { compile } from '../timeline/compile';
import type { Timeline } from '../timeline/types';
import { drawCharacter } from './draw';
import { computePose, type Pose } from './pose';
import { HEAD_R } from './rig';

export interface StillCell {
  emotion: Emotion;
  gesture: Gesture;
  action?: FaceAction;
  effects?: Effect[];
  /** What the mascot is saying (drives the mouth). */
  text?: string;
}

/** Region of character space shown, in head radii (head centre = 0,0). */
export interface Crop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The face and its effects. */
export const FACE_CROP: Crop = { left: -1.6, top: -1.75, right: 1.6, bottom: 1.45 };
/** Half body: room for the hands and the gestures. */
export const BODY_CROP: Crop = { left: -2.15, top: -2.3, right: 2.15, bottom: 2.6 };

const DEFAULT_TEXT = 'Attends, regarde bien ça.';
/** Seeds the timeline's choices: the same still for the same cell, whatever the mascot. */
const STILL_ID = 'still';
/** How far into the line a settled pose is taken: late enough for the gesture to have landed. */
const POSE_DELAY = 0.9;
const POSE_SHARE = 0.6;

/** The timeline of the mascot saying one line (its mouth follows an estimated timing: no voice needed). */
export function stillTimeline(mascot: Mascot, cell: StillCell): Timeline {
  const video = Video.parse({
    id: STILL_ID,
    title: STILL_ID,
    mascot: mascot.id,
    lines: [
      {
        id: 'l1',
        text: cell.text?.trim() || DEFAULT_TEXT,
        emotion: cell.emotion,
        gesture: cell.gesture,
        action: cell.action,
        effects: cell.effects,
      },
    ],
  });
  return compile(video);
}

/** The pose a contact sheet shows: the gesture landed, the eyes open (a blink caught by chance would hide the face). */
export function settledPose(timeline: Timeline): Pose {
  const line = timeline.lines[0];
  if (!line) throw new Error('Still timeline without a line');
  const t = line.start + Math.min(POSE_DELAY, (line.end - line.start) * POSE_SHARE);
  return { ...computePose(timeline, t), blink: 0 };
}

/** Draws the mascot in `box`, framed on `crop` (whatever falls outside the box is clipped). */
export function drawFramed(ctx: CanvasRenderingContext2D, mascot: Mascot, pose: Pose, box: Box, crop: Crop): void {
  const spanX = (crop.right - crop.left) * HEAD_R;
  const spanY = (crop.bottom - crop.top) * HEAD_R;
  const scale = Math.min(box.width / spanX, box.height / spanY);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.width, box.height);
  ctx.clip();
  ctx.translate(box.x + box.width / 2, box.y + box.height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-((crop.left + crop.right) / 2) * HEAD_R, -((crop.top + crop.bottom) / 2) * HEAD_R);
  drawCharacter(ctx, { look: mascot.look, seed: hashString(`look:${mascot.id}`) }, pose);
  ctx.restore();
}
