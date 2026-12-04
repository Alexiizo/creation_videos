// What a voice clip depends on, and which clips of a video are still valid. A clip whose line changed is never used
// (the lips would say other words): the line is shown as "to re-voice".

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { VoiceLineTiming } from '../../engine/timeline/types';
import type { Mascot } from '../../shared/schemas/mascot';
import { type Line, spokenText, type Video } from '../../shared/schemas/video';
import { type VoiceClip, VoiceManifest } from '../../shared/schemas/voice';
import { NotFoundError, paths, readJson } from '../workspace';

export const MANIFEST_FILE = 'manifest.json';

export interface ResolvedVoice {
  voiceId: string;
  model: string;
  stability: number;
  similarity: number;
  style: number;
  speed: number;
}

/** The mascot's voice, with the video's overrides. */
export function resolveVoice(video: Video, mascot: Mascot): ResolvedVoice {
  const base = mascot.voice;
  const own = video.voice ?? {};
  return {
    voiceId: own.voiceId ?? base.voiceId,
    model: own.model ?? base.model,
    stability: own.stability ?? base.stability,
    similarity: own.similarity ?? base.similarity,
    style: own.style ?? base.style,
    speed: own.speed ?? base.speed,
  };
}

export function clipHash(line: Line, voice: ResolvedVoice): string {
  return createHash('sha256')
    .update(JSON.stringify({ text: spokenText(line), voice }))
    .digest('hex')
    .slice(0, 32);
}

export function manifestPath(videoId: string): string {
  return join(paths.voiceDir(videoId), MANIFEST_FILE);
}

export async function readManifest(videoId: string): Promise<VoiceManifest> {
  try {
    return await readJson(manifestPath(videoId), VoiceManifest);
  } catch (error) {
    if (error instanceof NotFoundError) return VoiceManifest.parse({});
    throw error;
  }
}

function isValid(videoId: string, clip: VoiceClip | undefined, hash: string): clip is VoiceClip {
  return clip !== undefined && clip.hash === hash && existsSync(join(paths.voiceDir(videoId), clip.file));
}

export interface VoiceState {
  /** Timings of the lines whose clip matches the current text and voice. */
  timings: Record<string, VoiceLineTiming>;
  /** Lines without a valid clip (never voiced, or changed since). */
  missing: string[];
}

export async function voiceState(video: Video, mascot: Mascot): Promise<VoiceState> {
  const manifest = await readManifest(video.id);
  const voice = resolveVoice(video, mascot);
  const timings: Record<string, VoiceLineTiming> = {};
  const missing: string[] = [];
  for (const line of video.lines) {
    const clip = manifest.lines[line.id];
    if (isValid(video.id, clip, clipHash(line, voice))) {
      timings[line.id] = { lineId: line.id, duration: clip.duration, chars: clip.chars, file: clip.file };
    } else {
      missing.push(line.id);
    }
  }
  return { timings, missing };
}
