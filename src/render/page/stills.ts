// Video frames as images: one full frame, or a contact sheet (first frame, one frame per line, last frame) with the
// zones TikTok's interface covers shaded, so a single look tells whether the video works.

import { FRAME } from '../../engine/frame';
import { loadScene as loadSceneAssets, shadeSafeZones } from '../../engine/load';
import type { Scene } from '../../engine/scene';
import { font } from '../../engine/scene/text';
import type { FrameRequest, SceneRequest, StillsRequest } from './api';

const LABEL_HEIGHT = 44;
/** Default sampling of a line: late enough for the gesture to land, early enough to stay in the line. */
const LINE_SAMPLE = { delay: 0.7, share: 0.55 };
/** Decoding the voice needs an audio context; nothing is played. */
const DECODE_SAMPLE_RATE = 44100;

export async function loadScene(request: SceneRequest): Promise<Scene> {
  const context = new OfflineAudioContext(1, 1, DECODE_SAMPLE_RATE);
  return (await loadSceneAssets(request, context)).scene;
}

export function newCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  return { canvas, ctx };
}

function defaultTimes(scene: Scene): number[] {
  const times = [0];
  for (const line of scene.timeline.lines) {
    times.push(line.start + Math.min(LINE_SAMPLE.delay, (line.end - line.start) * LINE_SAMPLE.share));
  }
  times.push(Math.max(0, scene.duration - 1 / FRAME.fps));
  return times;
}

export async function drawFrame(request: FrameRequest): Promise<string> {
  const scene = await loadScene(request);
  const { canvas, ctx } = newCanvas(FRAME.width, FRAME.height);
  scene.draw(ctx, request.t);
  if (request.safeZones) shadeSafeZones(ctx);
  return canvas.toDataURL('image/png');
}

export async function drawStills(request: StillsRequest): Promise<string> {
  const scene = await loadScene(request);
  const times = request.times ?? defaultTimes(scene);
  const cellHeight = Math.round((request.cellWidth * FRAME.height) / FRAME.width);
  const rows = Math.ceil(times.length / request.columns);
  const sheet = newCanvas(request.columns * request.cellWidth, rows * (cellHeight + LABEL_HEIGHT));
  const frame = newCanvas(FRAME.width, FRAME.height);
  sheet.ctx.fillStyle = '#101014';
  sheet.ctx.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
  times.forEach((t, i) => {
    scene.draw(frame.ctx, t);
    if (request.safeZones) shadeSafeZones(frame.ctx);
    const x = (i % request.columns) * request.cellWidth;
    const y = Math.floor(i / request.columns) * (cellHeight + LABEL_HEIGHT);
    sheet.ctx.drawImage(frame.canvas, x, y + LABEL_HEIGHT, request.cellWidth, cellHeight);
    const lineIndex = scene.timeline.lines.findIndex((l) => t >= l.start && t < l.next);
    const label = `${t.toFixed(2)} s${lineIndex >= 0 ? ` · ${scene.timeline.lines[lineIndex]?.id}` : ''}`;
    sheet.ctx.fillStyle = '#ffffff';
    sheet.ctx.font = font(800, 24);
    sheet.ctx.textBaseline = 'middle';
    sheet.ctx.fillText(label, x + 10, y + LABEL_HEIGHT / 2);
  });
  return sheet.canvas.toDataURL('image/png');
}
