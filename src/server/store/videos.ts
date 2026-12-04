// The videos of the workspace (workspace/videos/<id>/video.json): list, read with their voice and renders, save
// without ever overwriting a change made in between (by Claude or another tab), create.

import { existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { SavedVideo, VideoDetail, VideoFiles, VideoSummary } from '../../shared/api';
import { Slug, slugify } from '../../shared/schemas/common';
import { Mascot } from '../../shared/schemas/mascot';
import { Video, type VideoInput } from '../../shared/schemas/video';
import { HttpError } from '../errors';
import { manifestPath, voiceState } from '../voice/clips';
import {
  InvalidDataError,
  parseJsonText,
  paths,
  readJson,
  readText,
  toWorkspacePath,
  WORKSPACE,
  writeJson,
} from '../workspace';
import { currentRevision, fileRef, revisionOf, WORKSPACE_URL } from './files';

const VIDEOS_DIR = join(WORKSPACE, 'videos');
const MAX_ID_SUFFIX = 99;
const FIRST_LINE = 'Écris ici la première phrase : celle qui arrête le pouce.';

export const SaveVideo = z.object({ video: z.unknown(), rev: z.string().min(1).max(64) });
export const NewVideo = z.object({
  title: z.string().trim().min(1).max(120),
  mascot: Slug,
  /** The idea or angle, in Alexis's words (kept as the video's angle). */
  idea: z.string().trim().max(300).optional(),
});
export type NewVideo = z.infer<typeof NewVideo>;

async function readVideo(id: string): Promise<SavedVideo> {
  const path = paths.video(id);
  const text = await readText(path);
  return { video: parseJsonText(path, text, Video), rev: revisionOf(text) };
}

async function videoFiles(id: string): Promise<VideoFiles> {
  const dir = paths.renderDir(id);
  const [mp4, cover, stills] = await Promise.all([
    fileRef(join(dir, `${id}.mp4`)),
    fileRef(join(dir, 'cover.png')),
    fileRef(join(dir, 'stills.png')),
  ]);
  return { mp4, cover, stills };
}

/** When the video last changed: its script, or its voice. */
async function lastChange(id: string): Promise<string> {
  const times = await Promise.all(
    [paths.video(id), manifestPath(id)].map(async (path) => (existsSync(path) ? (await stat(path)).mtimeMs : 0)),
  );
  return new Date(Math.max(...times)).toISOString();
}

async function summarize(id: string, mascots: Map<string, Promise<Mascot | undefined>>): Promise<VideoSummary> {
  const [files, updatedAt] = await Promise.all([videoFiles(id), lastChange(id)]);
  try {
    const { video } = await readVideo(id);
    if (!mascots.has(video.mascot)) {
      mascots.set(
        video.mascot,
        readJson(paths.mascot(video.mascot), Mascot).catch(() => undefined),
      );
    }
    const mascot = await mascots.get(video.mascot);
    const voiceMissing = mascot ? (await voiceState(video, mascot)).missing.length : video.lines.length;
    const { title, status } = video;
    return { id, title, mascot: video.mascot, lines: video.lines.length, status, voiceMissing, files, updatedAt };
  } catch (error) {
    if (!(error instanceof InvalidDataError)) throw error;
    return {
      id,
      title: id,
      mascot: '',
      lines: 0,
      status: 'draft',
      voiceMissing: 0,
      files,
      updatedAt,
      error: error.message,
    };
  }
}

export async function listVideos(): Promise<VideoSummary[]> {
  if (!existsSync(VIDEOS_DIR)) return [];
  const entries = await readdir(VIDEOS_DIR, { withFileTypes: true });
  const ids = entries
    .filter((entry) => entry.isDirectory() && Slug.safeParse(entry.name).success)
    .map((entry) => entry.name)
    .filter((id) => existsSync(paths.video(id)));
  const mascots = new Map<string, Promise<Mascot | undefined>>();
  const videos = await Promise.all(ids.map((id) => summarize(id, mascots)));
  return videos.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getVideo(id: string): Promise<VideoDetail> {
  const { video, rev } = await readVideo(id);
  const mascot = await readJson(paths.mascot(video.mascot), Mascot);
  const { timings, missing } = await voiceState(video, mascot);
  const assetBase = `${WORKSPACE_URL}${toWorkspacePath(paths.videoDir(id))}/`;
  const [files, updatedAt] = await Promise.all([videoFiles(id), lastChange(id)]);
  return { video, rev, mascot, voice: { timings, missing, base: `${assetBase}voice/` }, assetBase, files, updatedAt };
}

export async function saveVideo(id: string, input: z.infer<typeof SaveVideo>): Promise<SavedVideo> {
  const video = Video.parse(input.video);
  if (video.id !== id) throw new HttpError(400, 'L’identifiant de la vidéo ne peut pas changer.');
  const path = paths.video(id);
  if ((await currentRevision(path)) !== input.rev) {
    throw new HttpError(409, 'La vidéo a changé entre-temps (Claude ou un autre onglet) : recharge-la.', {
      current: await getVideo(id),
    });
  }
  await writeJson(path, video);
  return readVideo(id);
}

function freeId(title: string): string {
  const base = slugify(title) || 'video';
  for (let n = 1; n <= MAX_ID_SUFFIX; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!existsSync(paths.videoDir(id))) return id;
  }
  throw new HttpError(409, `Trop de vidéos nommées « ${base} » : choisis un autre titre.`);
}

export async function createVideo(input: NewVideo): Promise<SavedVideo> {
  if (!existsSync(paths.mascot(input.mascot))) throw new HttpError(404, `Mascotte introuvable : ${input.mascot}`);
  const id = freeId(input.title);
  const draft: VideoInput = {
    id,
    title: input.title,
    mascot: input.mascot,
    angle: input.idea ?? '',
    lines: [{ id: 'l1', text: FIRST_LINE, emotion: 'determined', gesture: 'point-camera' }],
  };
  await writeJson(paths.video(id), Video.parse(draft));
  return readVideo(id);
}
