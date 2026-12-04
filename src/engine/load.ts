// Browser side: everything a scene needs before its first frame — images, emoji glyphs, the voice clips and their
// loudness. Shared by the render page (headless Chromium) and the Atelier's live preview, so both draw the same thing.

import type { Mascot } from '../shared/schemas/mascot';
import type { Video } from '../shared/schemas/video';
import { loadGlyphs } from './fonts';
import { FRAME, SAFE } from './frame';
import { createScene, emojiTexts, imageSources, type Scene } from './scene';
import { compile } from './timeline/compile';
import type { Timeline, VoiceLineTiming } from './timeline/types';

const SAFE_SHADE = 'rgba(255, 40, 80, 0.22)';

async function loadImage(url: string): Promise<CanvasImageSource | undefined> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    // A missing image is drawn as a visible placeholder ("image manquante"), never silently skipped.
    return undefined;
  }
}

/** The images of a video (overlays, logo, background), keyed by their path in the video. */
export async function loadImages(video: Video, assetBase: string): Promise<Map<string, CanvasImageSource>> {
  const images = new Map<string, CanvasImageSource>();
  await Promise.all(
    imageSources(video).map(async (src) => {
      const image = await loadImage(`${assetBase}${src}`);
      if (image) images.set(src, image);
    }),
  );
  return images;
}

/** Decodes every voice clip of the timeline (file name → audio). */
export async function decodeClips(
  audio: Timeline['audio'],
  voiceBase: string,
  context: BaseAudioContext,
): Promise<Map<string, AudioBuffer>> {
  const buffers = new Map<string, AudioBuffer>();
  for (const clip of audio) {
    if (buffers.has(clip.file)) continue;
    const response = await fetch(`${voiceBase}${clip.file}`);
    if (!response.ok) throw new Error(`Voice clip missing: ${clip.file}`);
    buffers.set(clip.file, await context.decodeAudioData(await response.arrayBuffer()));
  }
  return buffers;
}

/** Loudness of the voice per video frame (RMS, normalised): it drives how wide the mouth opens. */
export function loudnessOf(
  audio: Timeline['audio'],
  buffers: ReadonlyMap<string, AudioBuffer>,
  fps: number,
  duration: number,
): Timeline['loudness'] {
  if (audio.length === 0) return undefined;
  const values = new Array<number>(Math.ceil(duration * fps) + 1).fill(0);
  for (const clip of audio) {
    const buffer = buffers.get(clip.file);
    if (!buffer) continue;
    const data = buffer.getChannelData(0);
    const window = Math.round(buffer.sampleRate / fps);
    for (let f = 0; f * window < data.length; f++) {
      let sum = 0;
      const end = Math.min(data.length, (f + 1) * window);
      for (let i = f * window; i < end; i++) sum += (data[i] ?? 0) ** 2;
      const index = Math.round(clip.start * fps) + f;
      if (index < values.length) {
        values[index] = Math.max(values[index] ?? 0, Math.sqrt(sum / Math.max(1, end - f * window)));
      }
    }
  }
  const peak = Math.max(...values, 1e-6);
  return { fps, values: values.map((v) => v / peak) };
}

export interface SceneSource {
  video: Video;
  mascot: Mascot;
  voice?: Record<string, VoiceLineTiming>;
  /** URL of the video's folder, ending with "/" (images are relative to it). */
  assetBase: string;
}

export interface LoadedScene {
  scene: Scene;
  /** The decoded voice clips (empty without voice), to play them in sync. */
  clips: Map<string, AudioBuffer>;
}

/** Loads everything, then builds the scene. `context` decodes the voice (an OfflineAudioContext is enough). */
export async function loadScene(source: SceneSource, context: BaseAudioContext): Promise<LoadedScene> {
  const voiceBase = `${source.assetBase}voice/`;
  const first = compile(source.video, { voice: source.voice });
  const [images, clips] = await Promise.all([
    loadImages(source.video, source.assetBase),
    decodeClips(first.audio, voiceBase, context),
    loadGlyphs(emojiTexts(source.video)),
  ]);
  const loudness = loudnessOf(first.audio, clips, FRAME.fps, first.duration);
  const scene = createScene({ video: source.video, mascot: source.mascot, voice: source.voice, loudness, images });
  return { scene, clips };
}

/** Shades what TikTok's interface covers (to check that nothing important sits there). */
export function shadeSafeZones(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.fillStyle = SAFE_SHADE;
  ctx.fillRect(0, 0, FRAME.width, SAFE.top);
  ctx.fillRect(0, SAFE.bottom, FRAME.width, FRAME.height - SAFE.bottom);
  ctx.fillRect(0, SAFE.top, SAFE.left, SAFE.bottom - SAFE.top);
  ctx.fillRect(SAFE.right, SAFE.top, FRAME.width - SAFE.right, SAFE.buttons.y0 - SAFE.top);
  ctx.fillRect(SAFE.buttons.x, SAFE.buttons.y0, FRAME.width - SAFE.buttons.x, SAFE.bottom - SAFE.buttons.y0);
  ctx.restore();
}
