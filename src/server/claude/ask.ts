// Requests to Claude from the Atelier's panel: one conversation per scope, one request at a time per scope, the
// context of what Alexis is looking at, and "undo this request" (the video as it was before).

import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { z } from 'zod';
import type { ClaudeStatus, SavedVideo } from '../../shared/api';
import { ClaudeScope, type Job, type JobStatus, MAX_PROMPT } from '../../shared/schemas/job';
import { Video } from '../../shared/schemas/video';
import { HttpError } from '../errors';
import type { JobRunner } from '../jobs/runner';
import { listJobs, readJob } from '../jobs/store';
import { noteAction, readSession } from '../session';
import { revisionOf } from '../store/files';
import { parseJsonText, paths, readJson, readText, safeJoin, WORKSPACE, writeFileAtomic } from '../workspace';
import { findClaude } from './binary';
import { readConversation, writeConversation } from './conversations';
import { describeScope, scopeKey } from './scope';

export const AskClaude = z.object({ scope: ClaudeScope, prompt: z.string().trim().min(1).max(MAX_PROMPT) });

const PENDING: ReadonlySet<JobStatus> = new Set(['queued', 'running', 'paused']);
const PREVIEW = 80;
const CLAUDE_MISSING =
  'Claude Code est introuvable : installe-le (ou mets son chemin dans ATELIER_CLAUDE, fichier .env), puis relance l’Atelier.';

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW ? `${flat.slice(0, PREVIEW - 1)}…` : flat;
}

/** The Claude jobs of a scope, most recent first. */
export async function scopeJobs(scope: ClaudeScope): Promise<Job[]> {
  const key = scopeKey(scope);
  return (await listJobs()).filter((job) => job.params.kind === 'claude' && scopeKey(job.params.scope) === key);
}

async function ensureIdle(scope: ClaudeScope): Promise<void> {
  const pending = (await scopeJobs(scope)).find((job) => PENDING.has(job.status));
  if (!pending) return;
  throw new HttpError(
    409,
    pending.status === 'paused'
      ? `Une demande est en pause sur ${describeScope(scope)} : reprends-la ou abandonne-la.`
      : `Claude travaille déjà sur ${describeScope(scope)} : attends qu’il ait fini, ou arrête-le.`,
  );
}

/** Requests shown in the panel's history. */
const HISTORY = 20;

export async function claudeStatus(scope: ClaudeScope): Promise<ClaudeStatus> {
  const [conversation, jobs] = await Promise.all([readConversation(scope), scopeJobs(scope)]);
  return {
    available: findClaude() !== undefined,
    continues: conversation.sessionId !== null,
    jobs: jobs.slice(0, HISTORY),
  };
}

function seconds(value: number): string {
  return `${value.toFixed(1).replace('.', ',')} s`;
}

/** What Alexis is looking at, in words, from the Atelier's state (never trusted as sent by the page). */
async function lookingAt(scope: ClaudeScope): Promise<string | undefined> {
  const session = await readSession();
  if (!session?.video || (scope.kind === 'video' && session.video !== scope.video)) return undefined;
  const parts = scope.kind === 'atelier' ? [`la vidéo « ${session.video} » est ouverte`] : [];
  if (session.line) {
    const video = await readJson(paths.video(session.video), Video);
    const line = video.lines.find((l) => l.id === session.line);
    parts.push(`il regarde la phrase ${session.line}${line ? ` (« ${preview(line.text)} »)` : ''}`);
  }
  if (session.time !== undefined) parts.push(`à ${seconds(session.time)}`);
  if (session.selection) parts.push(`sélection : ${session.selection}`);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

export async function askClaude(runner: JobRunner, input: z.infer<typeof AskClaude>): Promise<Job> {
  const { scope, prompt } = input;
  if (!findClaude()) throw new HttpError(503, CLAUDE_MISSING);
  if (scope.kind === 'video' && !existsSync(paths.video(scope.video))) {
    throw new HttpError(404, `Vidéo introuvable : ${scope.video}`);
  }
  await ensureIdle(scope);
  const conversation = await readConversation(scope);
  const sessionId = conversation.sessionId ?? randomUUID();
  if (!conversation.sessionId) await writeConversation(scope, sessionId);
  const job = await runner.create(
    { kind: 'claude', scope, prompt, context: await lookingAt(scope) },
    { claude: { sessionId, continues: conversation.sessionId !== null, resumes: 0 } },
  );
  await noteAction(`a demandé à Claude (${describeScope(scope)}) : « ${preview(prompt)} »`);
  return job;
}

export async function newConversation(scope: ClaudeScope): Promise<ClaudeStatus> {
  await ensureIdle(scope);
  await writeConversation(scope, null);
  return claudeStatus(scope);
}

/** Puts the video back as it was before a Claude request. */
export async function undoRequest(jobId: string): Promise<SavedVideo> {
  const job = await readJob(jobId);
  const params = job.params;
  if (params.kind !== 'claude' || params.scope.kind !== 'video' || !job.claude?.backup) {
    throw new HttpError(409, 'Rien à annuler pour cette demande.');
  }
  await ensureIdle(params.scope);
  const backup = safeJoin(WORKSPACE, job.claude.backup);
  const text = await readText(backup);
  const video = parseJsonText(backup, text, Video);
  await writeFileAtomic(paths.video(video.id), text);
  await noteAction(`a annulé la demande à Claude « ${preview(params.prompt)} »`);
  return { video, rev: revisionOf(text) };
}
