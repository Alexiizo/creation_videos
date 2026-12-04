// Files of the workspace as the interface loads them, and file versions (to refuse saving over someone else's change).

import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import type { FileRef } from '../../shared/api';
import { NotFoundError, toWorkspacePath } from '../workspace';

/** URL prefix of the workspace's served files (see routes/files.ts for what may be served). */
export const WORKSPACE_URL = '/workspace/';

/** The file as the interface links to it, or undefined when it does not exist. */
export async function fileRef(path: string): Promise<FileRef | undefined> {
  try {
    const info = await stat(path);
    const url = `${WORKSPACE_URL}${toWorkspacePath(path)}?v=${Math.round(info.mtimeMs)}`;
    return { url, updatedAt: info.mtime.toISOString(), bytes: info.size };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

export function revisionOf(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/** The current version of a file (its content's hash). */
export async function currentRevision(path: string): Promise<string> {
  try {
    return revisionOf(await readFile(path, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundError(`Not found: ${path}`);
    throw error;
  }
}
