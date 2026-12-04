// Renders a video to MP4: the page encodes every frame (WebCodecs H.264) and streams it here; ffmpeg places each voice
// clip at its time and does a final x264 pass (High profile, yuv420p, faststart: what TikTok, Reels and Shorts expect).

import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { FRAME } from '../engine/frame';
import { paths, writeFileAtomic } from '../server/workspace';
import { dataUrlToBytes, openRenderPage } from './browser';
import { runFfmpeg } from './ffmpeg';
import type { EncodeResult } from './page/api';
import { sceneRequest } from './scene-request';

/** High intermediate bitrate: the final x264 pass decides the delivered quality. */
const INTERMEDIATE_BITRATE = 16_000_000;
const FINAL = { crf: '18', preset: 'medium', audioBitrate: '192k', sampleRate: '44100' };

export interface RenderResult {
  file: string;
  cover: string;
  duration: number;
  frames: number;
}

function audioMixArgs(result: EncodeResult, voiceDir: string): { inputs: string[]; filter: string[] } {
  if (result.audio.length === 0) return { inputs: [], filter: [] };
  const inputs = result.audio.flatMap((clip) => ['-i', join(voiceDir, clip.file)]);
  const delayed = result.audio.map((clip, i) => {
    const ms = Math.round(clip.start * 1000);
    return `[${i + 1}:a]aresample=${FINAL.sampleRate},adelay=${ms}|${ms}[a${i}]`;
  });
  const labels = result.audio.map((_, i) => `[a${i}]`).join('');
  const mix = `${labels}amix=inputs=${result.audio.length}:normalize=0:dropout_transition=0,apad[aout]`;
  return { inputs, filter: ['-filter_complex', [...delayed, mix].join(';'), '-map', '0:v', '-map', '[aout]'] };
}

export async function renderVideo(
  videoId: string,
  onProgress?: (done: number, total: number) => void,
): Promise<RenderResult> {
  const request = await sceneRequest(videoId);
  const dir = paths.renderDir(videoId);
  await mkdir(dir, { recursive: true });
  const raw = join(dir, '.video.h264');
  const stream = createWriteStream(raw);
  const render = await openRenderPage({
    atelierWrite: async (base64: string) => {
      if (!stream.write(Buffer.from(base64, 'base64'))) await once(stream, 'drain');
    },
    atelierProgress: (done: number, total: number) => onProgress?.(done, total),
  });
  let result: EncodeResult;
  let coverUrl: string;
  try {
    result = await render.page.evaluate((req) => window.atelier.encode(req), {
      ...request,
      fps: FRAME.fps,
      bitrate: INTERMEDIATE_BITRATE,
    });
    const coverAt = request.video.publish.coverAt ?? 0;
    coverUrl = await render.page.evaluate((req) => window.atelier.frame(req), {
      ...request,
      t: coverAt,
      safeZones: false,
    });
  } finally {
    stream.end();
    await once(stream, 'close');
    await render.close();
  }

  const file = join(dir, `${request.video.id}.mp4`);
  const audio = audioMixArgs(result, paths.voiceDir(videoId));
  await runFfmpeg([
    '-r',
    String(FRAME.fps),
    '-f',
    'h264',
    '-i',
    raw,
    ...audio.inputs,
    ...audio.filter,
    '-c:v',
    'libx264',
    '-preset',
    FINAL.preset,
    '-crf',
    FINAL.crf,
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    // Chromium encodes with the BT.709 matrix (measured on a known color) but does not say so: tag it for every player.
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_range',
    'tv',
    '-r',
    String(FRAME.fps),
    ...(audio.inputs.length > 0 ? ['-c:a', 'aac', '-b:a', FINAL.audioBitrate, '-ar', FINAL.sampleRate] : []),
    '-t',
    result.duration.toFixed(3),
    '-movflags',
    '+faststart',
    file,
  ]);
  await rm(raw, { force: true });
  const cover = join(dir, 'cover.png');
  await writeFileAtomic(cover, dataUrlToBytes(coverUrl));
  return { file, cover, duration: result.duration, frames: result.frames };
}
