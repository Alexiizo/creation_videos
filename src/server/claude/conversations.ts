// One Claude conversation per scope (the whole Atelier, or one video): a new request continues it ("non, plus grand")
// until Alexis starts a new one. Stored in workspace/.atelier/claude/<scope>.json.

import { join } from 'node:path';
import { z } from 'zod';
import { IsoDate, nowIso } from '../../shared/schemas/common';
import type { ClaudeScope } from '../../shared/schemas/job';
import { NotFoundError, readJson, STATE_DIR, safeJoin, writeJson } from '../workspace';
import { scopeKey } from './scope';

const CONVERSATIONS_DIR = join(STATE_DIR, 'claude');

export const Conversation = z.object({
  /** The Claude Code session a new request continues; null = the next request starts a fresh conversation. */
  sessionId: z.uuid().nullable(),
  updatedAt: IsoDate,
});
export type Conversation = z.infer<typeof Conversation>;

function conversationPath(scope: ClaudeScope): string {
  return safeJoin(CONVERSATIONS_DIR, `${scopeKey(scope)}.json`);
}

export async function readConversation(scope: ClaudeScope): Promise<Conversation> {
  try {
    return await readJson(conversationPath(scope), Conversation);
  } catch (error) {
    if (error instanceof NotFoundError) return { sessionId: null, updatedAt: nowIso() };
    throw error;
  }
}

export async function writeConversation(scope: ClaudeScope, sessionId: string | null): Promise<Conversation> {
  const conversation: Conversation = { sessionId, updatedAt: nowIso() };
  await writeJson(conversationPath(scope), conversation);
  return conversation;
}
