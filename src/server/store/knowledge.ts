// What Claude follows, shown in the Atelier's "Savoir": the project documents (docs/) and the playbooks (knowledge/).
// Read-only here: Claude writes them.

import { existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { KnowledgeEntry } from '../../shared/api';
import { mayWrite } from '../claude/scope';
import { HttpError } from '../errors';
import { ROOT, readText } from '../workspace';

const PROJECT_DOCS = ['docs/VISION.md', 'docs/FEUILLE-DE-ROUTE.md', 'docs/LECONS.md'];
export const KNOWLEDGE_DIR = join(ROOT, 'knowledge');
export const DOCS_DIR = join(ROOT, 'docs');
const PLAYBOOK = /^[a-z0-9-]+\.md$/;
const HEADING = /^#\s+(.+)$/m;

async function playbooks(): Promise<string[]> {
  if (!existsSync(KNOWLEDGE_DIR)) return [];
  return (await readdir(KNOWLEDGE_DIR))
    .filter((name) => PLAYBOOK.test(name))
    .sort()
    .map((name) => `knowledge/${name}`);
}

async function entry(path: string, group: KnowledgeEntry['group']): Promise<KnowledgeEntry | undefined> {
  const file = join(ROOT, path);
  if (!existsSync(file)) return undefined;
  const [text, info] = await Promise.all([readText(file), stat(file)]);
  const title = HEADING.exec(text)?.[1]?.trim() ?? path;
  const editable = mayWrite({ kind: 'atelier' }, path);
  return { path, title, group, updatedAt: info.mtime.toISOString(), editable };
}

export async function listKnowledge(): Promise<KnowledgeEntry[]> {
  const entries = await Promise.all([
    ...PROJECT_DOCS.map((path) => entry(path, 'Projet')),
    ...(await playbooks()).map((path) => entry(path, 'Playbooks')),
  ]);
  return entries.filter((item): item is KnowledgeEntry => item !== undefined);
}

/** Only the listed documents can be read: never an arbitrary path. */
export async function readKnowledge(path: string): Promise<string> {
  const allowed = [...PROJECT_DOCS, ...(await playbooks())];
  if (!allowed.includes(path)) throw new HttpError(404, `Document introuvable : ${path}`);
  return readText(join(ROOT, path));
}
