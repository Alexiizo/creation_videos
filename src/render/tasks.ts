// The render tasks, shared by the command line and the Atelier's background jobs.

import { join } from 'node:path';
import { paths, readJson, writeFileAtomic } from '../server/workspace';
import { Mascot } from '../shared/schemas/mascot';
import { dataUrlToBytes, openRenderPage } from './browser';
import { sceneRequest } from './scene-request';
import { SHEET_SECTIONS, sheetRequest } from './sheets';

const STILLS = { columns: 4, cellWidth: 360 };

/** The mascot's contact sheets; returns the written files. */
export async function renderSheets(mascotId: string): Promise<string[]> {
  const mascot = await readJson(paths.mascot(mascotId), Mascot);
  const render = await openRenderPage();
  const files: string[] = [];
  try {
    for (const section of SHEET_SECTIONS) {
      const dataUrl = await render.page.evaluate((req) => window.atelier.sheet(req), sheetRequest(section, mascot));
      const out = paths.mascotSheet(mascot.id, section.name);
      await writeFileAtomic(out, dataUrlToBytes(dataUrl));
      files.push(out);
    }
  } finally {
    await render.close();
  }
  return files;
}

/** A contact sheet of the video (first frame, one per line, last frame), TikTok's zones shaded. */
export async function renderStills(videoId: string, times?: number[], safeZones = true): Promise<string> {
  const request = await sceneRequest(videoId);
  const render = await openRenderPage();
  try {
    const dataUrl = await render.page.evaluate((req) => window.atelier.stills(req), {
      ...request,
      ...STILLS,
      times,
      safeZones,
    });
    const out = join(paths.renderDir(videoId), 'stills.png');
    await writeFileAtomic(out, dataUrlToBytes(dataUrl));
    return out;
  } finally {
    await render.close();
  }
}

/** Full-size frames at the given times. */
export async function renderFrames(videoId: string, times: readonly number[], safeZones = true): Promise<string[]> {
  const request = await sceneRequest(videoId);
  const render = await openRenderPage();
  const files: string[] = [];
  try {
    for (const t of times) {
      const dataUrl = await render.page.evaluate((req) => window.atelier.frame(req), { ...request, t, safeZones });
      const out = join(paths.renderDir(videoId), `frame-${t.toFixed(2)}.png`);
      await writeFileAtomic(out, dataUrlToBytes(dataUrl));
      files.push(out);
    }
  } finally {
    await render.close();
  }
  return files;
}
