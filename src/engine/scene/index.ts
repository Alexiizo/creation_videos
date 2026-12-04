// A whole video as a pure function of time: createScene(...) once, then draw(ctx, t) for any t, in any order. The same
// code draws the live preview in the Atelier and every frame of the final MP4.

import type { Mascot } from '../../shared/schemas/mascot';
import type { Video } from '../../shared/schemas/video';
import { type CharacterStyle, drawCharacter } from '../character/draw';
import { computePose } from '../character/pose';
import { hashString } from '../core/math';
import { FRAME } from '../frame';
import { compile, lineAt } from '../timeline/compile';
import type { Timeline, VoiceLineTiming } from '../timeline/types';
import { drawBackground, drawHalo, paintBackground } from './background';
import { type Camera, cameraAt } from './camera';
import { drawCaptions } from './captions';
import { drawEmojis, drawFlash, drawVignette } from './effects';
import { drawHook } from './hook';
import { overlayLayout } from './layout';
import { drawCutawayBackdrop, drawOverlay, type OverlayContext, overlayPresence } from './overlays';

export interface SceneInput {
  video: Video;
  mascot: Mascot;
  /** Real voice timings per line id (from the voice manifest). */
  voice?: Record<string, VoiceLineTiming>;
  loudness?: Timeline['loudness'];
  /** Loaded images, keyed by their path in the video (overlays, logo, background image). */
  images?: ReadonlyMap<string, CanvasImageSource>;
}

export interface Scene {
  timeline: Timeline;
  duration: number;
  draw(ctx: CanvasRenderingContext2D, t: number): void;
  /** Where the camera puts the head at time t (for checks: captions and inserts never cover the face). */
  cameraAt(t: number): Camera;
}

const HALO_RADIUS = 560;

/** Every image a video needs, to load before drawing. */
export function imageSources(video: Video): string[] {
  const sources = new Set<string>();
  if (video.background.kind === 'image') sources.add(video.background.src);
  for (const line of video.lines) {
    const o = line.overlay;
    if (o?.kind === 'image') sources.add(o.src);
    if (o?.kind === 'cta' && o.logo) sources.add(o.logo);
  }
  return [...sources];
}

/** Every emoji a video shows, to load their glyphs before drawing. */
export function emojiTexts(video: Video): string[] {
  return video.lines.flatMap((line) => (line.emojis ?? []).map((e) => e.emoji));
}

/** The phone the mascot holds shows the app: the first phone capture of the video. */
function phoneScreen(video: Video, images: ReadonlyMap<string, CanvasImageSource>): CanvasImageSource | undefined {
  for (const line of video.lines) {
    if (line.overlay?.kind === 'image' && line.overlay.frame === 'phone') return images.get(line.overlay.src);
  }
  return undefined;
}

export function createScene(input: SceneInput): Scene {
  const { video, mascot } = input;
  const images = input.images ?? new Map<string, CanvasImageSource>();
  const timeline = compile(video, { voice: input.voice, loudness: input.loudness });
  const backgroundImage = video.background.kind === 'image' ? images.get(video.background.src) : undefined;
  const background = paintBackground(video.background, video.palette, timeline.seed, backgroundImage);
  const style: CharacterStyle = {
    look: mascot.look,
    seed: hashString(`look:${mascot.id}`),
    phoneScreen: phoneScreen(video, images),
  };
  const overlays: OverlayContext = { palette: video.palette, images };

  function draw(ctx: CanvasRenderingContext2D, t: number): void {
    const camera = cameraAt(timeline, t);
    const line = timeline.lines[lineAt(timeline, t)];
    const cutaway = line?.overlay && overlayLayout(line.overlay) === 'cutaway' ? overlayPresence(line, t) : 0;
    ctx.save();
    ctx.clearRect(0, 0, FRAME.width, FRAME.height);
    drawBackground(ctx, background, camera);
    if (cutaway < 1) {
      drawHalo(ctx, camera.x, camera.y, HALO_RADIUS * camera.scale);
      ctx.save();
      ctx.translate(camera.x, camera.y);
      ctx.rotate(camera.rotation);
      ctx.scale(camera.scale, camera.scale);
      drawCharacter(ctx, style, computePose(timeline, t));
      ctx.restore();
    }
    drawCutawayBackdrop(ctx, cutaway, video.palette);
    if (line) drawOverlay(ctx, line, t, overlays);
    drawEmojis(ctx, timeline, t, camera);
    drawCaptions(ctx, timeline, t);
    drawHook(ctx, timeline, t);
    drawFlash(ctx, timeline, t);
    drawVignette(ctx);
    ctx.restore();
  }

  return { timeline, duration: timeline.duration, draw, cameraAt: (t) => cameraAt(timeline, t) };
}
