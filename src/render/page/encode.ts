// Encodes a whole video in the page: every frame drawn by the engine, encoded to H.264 by WebCodecs, streamed to Node
// in chunks (never the whole video in memory). Node then muxes the voice and finalises the MP4 with ffmpeg.

import { FRAME } from '../../engine/frame';
import type { EncodeRequest, EncodeResult } from './api';
import { loadScene, newCanvas } from './stills';

/** Highest quality first; level 4.2 covers 1080×1920 at 30 fps. */
const CODECS = ['avc1.64002a', 'avc1.4d002a', 'avc1.42e02a'];
const KEYFRAME_SECONDS = 2;
const MAX_QUEUE = 6;
const FLUSH_BYTES = 4 * 1024 * 1024;
const PROGRESS_EVERY = 15;

async function pickCodec(bitrate: number, fps: number): Promise<string> {
  for (const codec of CODECS) {
    const { supported } = await VideoEncoder.isConfigSupported({
      codec,
      width: FRAME.width,
      height: FRAME.height,
      bitrate,
      framerate: fps,
    });
    if (supported) return codec;
  }
  throw new Error('This browser cannot encode H.264 (WebCodecs)');
}

async function toBase64(parts: Uint8Array[]): Promise<string> {
  const reader = new FileReader();
  const done = new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error);
  });
  reader.readAsDataURL(new Blob(parts as BlobPart[]));
  return done;
}

export async function encodeVideo(request: EncodeRequest): Promise<EncodeResult> {
  const fps = request.fps;
  const scene = await loadScene(request);
  const codec = await pickCodec(request.bitrate, fps);
  const { canvas, ctx } = newCanvas(FRAME.width, FRAME.height);
  const total = Math.ceil(scene.duration * fps);
  let pending: Uint8Array[] = [];
  let pendingBytes = 0;
  let failure: Error | undefined;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      pending.push(data);
      pendingBytes += data.byteLength;
    },
    error: (error) => {
      failure = error;
    },
  });
  encoder.configure({
    codec,
    width: FRAME.width,
    height: FRAME.height,
    bitrate: request.bitrate,
    framerate: fps,
    avc: { format: 'annexb' },
    latencyMode: 'quality',
  });
  const flush = async (): Promise<void> => {
    if (pending.length === 0) return;
    const parts = pending;
    pending = [];
    pendingBytes = 0;
    await window.atelierWrite(await toBase64(parts));
  };
  for (let i = 0; i < total; i++) {
    if (failure) throw failure;
    scene.draw(ctx, i / fps);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
    encoder.encode(frame, { keyFrame: i % (fps * KEYFRAME_SECONDS) === 0 });
    frame.close();
    while (encoder.encodeQueueSize > MAX_QUEUE)
      await new Promise((resolve) => encoder.addEventListener('dequeue', resolve, { once: true }));
    if (pendingBytes > FLUSH_BYTES) await flush();
    if (i % PROGRESS_EVERY === 0) await window.atelierProgress(i, total);
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  await flush();
  await window.atelierProgress(total, total);
  return { frames: total, codec, duration: scene.duration, audio: scene.timeline.audio };
}
