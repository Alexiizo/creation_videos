// The French title of a job, as listed in the Atelier ("Rendu MP4 · Laisser en vu").

import type { JobParams } from '../../shared/schemas/job';
import { Mascot } from '../../shared/schemas/mascot';
import { Video } from '../../shared/schemas/video';
import { paths, readJson } from '../workspace';

const PROMPT_PREVIEW = 70;

async function videoTitle(id: string): Promise<string> {
  try {
    return (await readJson(paths.video(id), Video)).title;
  } catch {
    // A video being repaired keeps its id as title: the job itself will report the real error.
    return id;
  }
}

async function mascotName(id: string): Promise<string> {
  try {
    return (await readJson(paths.mascot(id), Mascot)).name;
  } catch {
    return id;
  }
}

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > PROMPT_PREVIEW ? `${flat.slice(0, PROMPT_PREVIEW - 1)}…` : flat;
}

export async function jobTitle(params: JobParams): Promise<string> {
  switch (params.kind) {
    case 'stills':
      return `Planche · ${await videoTitle(params.video)}`;
    case 'video':
      return `Rendu MP4 · ${await videoTitle(params.video)}`;
    case 'sheets':
      return `Planches · ${await mascotName(params.mascot)}`;
    case 'voice':
      return `Voix · ${await videoTitle(params.video)}`;
    case 'claude':
      return `Claude · ${preview(params.prompt)}`;
  }
}
