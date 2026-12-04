// Voices a video line by line, only what changed (credits cost money). The manifest is saved after EVERY line, so an
// interruption never loses a paid clip.

import { join } from 'node:path';
import { hashString } from '../../engine/core/math';
import { Mascot } from '../../shared/schemas/mascot';
import { spokenText, Video } from '../../shared/schemas/video';
import { paths, readJson, writeFileAtomic, writeJson } from '../workspace';
import { clipHash, manifestPath, readManifest, resolveVoice, voiceState } from './clips';
import { synthesize } from './elevenlabs';

/** A clip lasts until its last character, plus a short natural tail. */
const TAIL_SECONDS = 0.12;

export interface VoiceOptions {
  /** Only these lines (default: every line without a valid clip). */
  only?: readonly string[];
  /** Regenerate even valid clips. */
  force?: boolean;
  onLine?: (lineId: string, index: number, total: number) => void;
}

export interface VoiceResult {
  generated: string[];
  kept: string[];
}

export function apiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key)
    throw new Error('Clé ElevenLabs absente : ajoute ELEVENLABS_API_KEY dans le fichier .env (modèle : .env.example).');
  return key;
}

export async function generateVoice(videoId: string, options: VoiceOptions = {}): Promise<VoiceResult> {
  const video = await readJson(paths.video(videoId), Video);
  const mascot = await readJson(paths.mascot(video.mascot), Mascot);
  const voice = resolveVoice(video, mascot);
  if (!voice.voiceId)
    throw new Error(`La mascotte « ${mascot.name} » n’a pas de voix : choisis-en une (identifiant ElevenLabs).`);
  const state = await voiceState(video, mascot);
  const wanted = new Set(options.only ?? (options.force ? video.lines.map((l) => l.id) : state.missing));
  const todo = video.lines.filter((l) => wanted.has(l.id));
  const key = todo.length > 0 ? apiKey() : '';
  const manifest = await readManifest(video.id);
  const generated: string[] = [];
  for (const [i, line] of todo.entries()) {
    options.onLine?.(line.id, i, todo.length);
    const index = video.lines.indexOf(line);
    const speech = await synthesize({
      apiKey: key,
      voice,
      text: spokenText(line),
      previousText: video.lines[index - 1]?.text,
      nextText: video.lines[index + 1]?.text,
      seed: hashString(`${video.id}:${line.id}`),
    });
    const file = `${line.id}.mp3`;
    await writeFileAtomic(join(paths.voiceDir(video.id), file), speech.audio);
    const last = speech.chars.reduce((max, c) => Math.max(max, c.end), 0);
    manifest.lines[line.id] = { hash: clipHash(line, voice), file, duration: last + TAIL_SECONDS, chars: speech.chars };
    await writeJson(manifestPath(video.id), manifest);
    generated.push(line.id);
  }
  return { generated, kept: video.lines.map((l) => l.id).filter((id) => !wanted.has(id)) };
}
