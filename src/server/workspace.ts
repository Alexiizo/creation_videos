// Node-side access to the workspace: paths that cannot escape it, validated JSON reads, atomic writes.

import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { z } from 'zod';
import { Slug } from '../shared/schemas/common';

export const ROOT = resolve(import.meta.dirname, '../..');
export const WORKSPACE = join(ROOT, 'workspace');
export const STATE_DIR = join(WORKSPACE, '.atelier');
export const FONTS_DIR = join(ROOT, 'assets', 'fonts');

export class NotFoundError extends Error {
  override name = 'NotFoundError';
}

export class InvalidDataError extends Error {
  override name = 'InvalidDataError';
}

/** Joins `parts` under `base` and refuses any result outside it ("..", absolute parts, symlink-free check). */
export function safeJoin(base: string, ...parts: string[]): string {
  const root = resolve(base);
  const target = resolve(root, ...parts);
  if (target !== root && !target.startsWith(root + sep)) {
    throw new InvalidDataError(`Path outside ${root}: ${parts.join('/')}`);
  }
  return target;
}

/** A file of the workspace as the interface and the job files name it: "videos/demo/render/demo.mp4". */
export function toWorkspacePath(file: string): string {
  return relative(WORKSPACE, file).split(sep).join('/');
}

export const paths = {
  videoDir: (id: string): string => safeJoin(WORKSPACE, 'videos', Slug.parse(id)),
  video: (id: string): string => join(paths.videoDir(id), 'video.json'),
  voiceDir: (id: string): string => join(paths.videoDir(id), 'voice'),
  renderDir: (id: string): string => join(paths.videoDir(id), 'render'),
  mascot: (id: string): string => safeJoin(WORKSPACE, 'mascots', `${Slug.parse(id)}.json`),
  mascotSheet: (id: string, section: string): string =>
    safeJoin(WORKSPACE, 'mascots', `${Slug.parse(id)}.sheet-${Slug.parse(section)}.png`),
};

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

/** Reads a text file. Missing → NotFoundError. */
export async function readText(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (isMissing(error)) throw new NotFoundError(`Not found: ${path}`);
    throw error;
  }
}

/** Reads and validates a JSON file. Missing → NotFoundError; malformed → InvalidDataError with the zod details. */
export async function readJson<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>> {
  return parseJsonText(path, await readText(path), schema);
}

/** Validates the JSON text of `path` (named in the errors). */
export function parseJsonText<S extends z.ZodType>(path: string, text: string, schema: S): z.output<S> {
  const name = relative(ROOT, path);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new InvalidDataError(`Invalid JSON in ${name}: ${(error as Error).message}`);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`);
    throw new InvalidDataError(`Invalid data in ${name}:\n- ${details.join('\n- ')}`);
  }
  return parsed.data;
}

/** Writes through a temporary file and a rename, so a reader never sees half a file. */
export async function writeFileAtomic(path: string, data: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(temporary, data);
  await rename(temporary, path);
}

export async function writeJson(path: string, data: unknown): Promise<void> {
  await writeFileAtomic(path, `${JSON.stringify(data, null, 2)}\n`);
}
