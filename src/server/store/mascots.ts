// The mascots (workspace/mascots/<id>.json) and their contact sheets.

import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { FileRef, MascotDetail, MascotSummary } from '../../shared/api';
import { Slug } from '../../shared/schemas/common';
import { Mascot } from '../../shared/schemas/mascot';
import { SHEET_NAMES } from '../../shared/sheets';
import { HttpError } from '../errors';
import { InvalidDataError, parseJsonText, paths, readText, WORKSPACE, writeJson } from '../workspace';
import { currentRevision, fileRef, revisionOf } from './files';

const MASCOTS_DIR = join(WORKSPACE, 'mascots');

export const SaveMascot = z.object({ mascot: z.unknown(), rev: z.string().min(1).max(64) });

async function readMascot(id: string): Promise<{ mascot: Mascot; rev: string }> {
  const path = paths.mascot(id);
  const text = await readText(path);
  return { mascot: parseJsonText(path, text, Mascot), rev: revisionOf(text) };
}

async function sheets(id: string): Promise<Record<string, FileRef>> {
  const found: Record<string, FileRef> = {};
  for (const name of SHEET_NAMES) {
    const ref = await fileRef(paths.mascotSheet(id, name));
    if (ref) found[name] = ref;
  }
  return found;
}

export async function listMascots(): Promise<MascotSummary[]> {
  if (!existsSync(MASCOTS_DIR)) return [];
  const ids = (await readdir(MASCOTS_DIR))
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .filter((id) => Slug.safeParse(id).success)
    .sort();
  return Promise.all(
    ids.map(async (id): Promise<MascotSummary> => {
      try {
        const { mascot } = await readMascot(id);
        return { id, name: mascot.name, mascot, sheets: await sheets(id) };
      } catch (error) {
        if (!(error instanceof InvalidDataError)) throw error;
        return { id, name: id, mascot: undefined, sheets: {}, error: error.message };
      }
    }),
  );
}

export async function getMascot(id: string): Promise<MascotDetail> {
  const { mascot, rev } = await readMascot(id);
  return { mascot, rev, sheets: await sheets(id) };
}

export async function saveMascot(id: string, input: z.infer<typeof SaveMascot>): Promise<MascotDetail> {
  const mascot = Mascot.parse(input.mascot);
  if (mascot.id !== id) throw new HttpError(400, 'L’identifiant de la mascotte ne peut pas changer.');
  const path = paths.mascot(id);
  if ((await currentRevision(path)) !== input.rev) {
    throw new HttpError(409, 'La mascotte a changé entre-temps (Claude ou un autre onglet) : recharge-la.', {
      current: await getMascot(id),
    });
  }
  await writeJson(path, mascot);
  return getMascot(id);
}
