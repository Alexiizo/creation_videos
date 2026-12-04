// What Alexis has open in the Atelier (workspace/.atelier/session.json), for Claude Code's session hook and for the
// context of a request to Claude from the Atelier's panel.

import { join } from 'node:path';
import { nowIso } from '../shared/schemas/common';
import { MAX_RECENT, SessionState, type SessionUpdate } from '../shared/schemas/session';
import { NotFoundError, readJson, STATE_DIR, writeJson } from './workspace';

const SESSION_FILE = join(STATE_DIR, 'session.json');

type OpenState = Omit<SessionUpdate, 'action'>;

interface SessionChange {
  /** What is open now (absent: unchanged). */
  open?: OpenState;
  /** Something Alexis just did, in French. */
  action?: string;
}

let writing: Promise<unknown> = Promise.resolve();

export async function readSession(): Promise<SessionState | undefined> {
  try {
    return await readJson(SESSION_FILE, SessionState);
  } catch (error) {
    if (error instanceof NotFoundError) return undefined;
    throw error;
  }
}

function openPart(state: SessionState | undefined): OpenState {
  if (!state) return { module: 'pilotage' };
  const { updatedAt: _updatedAt, recent: _recent, ...open } = state;
  return open;
}

async function apply(change: SessionChange): Promise<SessionState> {
  const previous = await readSession();
  const done = change.action ? [{ at: nowIso(), what: change.action }] : [];
  const recent = [...(previous?.recent ?? []), ...done].slice(-MAX_RECENT);
  const state = SessionState.parse({ ...(change.open ?? openPart(previous)), updatedAt: nowIso(), recent });
  await writeJson(SESSION_FILE, state);
  return state;
}

/** Changes are applied one after the other: a fast series of updates never loses one. */
function serialized(change: SessionChange): Promise<SessionState> {
  const result = writing.then(() => apply(change));
  writing = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export function updateSession(update: SessionUpdate): Promise<SessionState> {
  const { action, ...open } = update;
  return serialized({ open, action });
}

export function noteAction(action: string): Promise<SessionState> {
  return serialized({ action });
}
