// Job files: workspace/.atelier/jobs/<id>.json (+ <id>.log, the worker's own output, for diagnosis).

import { randomBytes } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { nowIso } from '../../shared/schemas/common';
import { FINAL_STATUSES, Job, JobId, type JobKind, type JobParams } from '../../shared/schemas/job';
import { InvalidDataError, readJson, STATE_DIR, safeJoin, writeJson } from '../workspace';

export const JOBS_DIR = join(STATE_DIR, 'jobs');
/** Jobs listed by the Atelier (the most recent ones). */
const LIST_LIMIT = 200;

export type Lane = 'render' | 'voice' | 'claude';

/** Jobs of the same lane run one at a time (one Chromium, one ElevenLabs sequence, one Claude). */
export const LANE: Record<JobKind, Lane> = {
  stills: 'render',
  video: 'render',
  sheets: 'render',
  voice: 'voice',
  claude: 'claude',
};

export function jobPath(id: string): string {
  return safeJoin(JOBS_DIR, `${JobId.parse(id)}.json`);
}

export function jobLogPath(id: string): string {
  return safeJoin(JOBS_DIR, `${JobId.parse(id)}.log`);
}

/** Sortable and readable: 20261204-104512-video-a3f9. */
export function newJobId(kind: JobKind, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  return `${stamp}-${kind}-${randomBytes(3).toString('hex')}`;
}

export function isFinal(job: Job): boolean {
  return FINAL_STATUSES.has(job.status);
}

export function newJob(params: JobParams, title: string, extra: Partial<Job> = {}): Job {
  const now = nowIso();
  return Job.parse({
    id: newJobId(params.kind),
    title,
    params,
    status: 'queued',
    createdAt: now,
    updatedAt: now,
    ...extra,
  });
}

export function readJob(id: string): Promise<Job> {
  return readJson(jobPath(id), Job);
}

export async function writeJob(job: Job): Promise<Job> {
  const saved = Job.parse({ ...job, updatedAt: nowIso() });
  await writeJson(jobPath(saved.id), saved);
  return saved;
}

/** The most recent jobs first. A broken job file is skipped (and reported), never fatal for the list. */
export async function listJobs(limit = LIST_LIMIT): Promise<Job[]> {
  let names: string[];
  try {
    names = await readdir(JOBS_DIR);
  } catch {
    return [];
  }
  const ids = names
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .filter((id) => JobId.safeParse(id).success)
    .sort()
    .reverse()
    .slice(0, limit);
  const jobs = await Promise.all(
    ids.map(async (id) => {
      try {
        return await readJob(id);
      } catch (error) {
        if (error instanceof InvalidDataError) console.warn(`[jobs] ${error.message}`);
        return undefined;
      }
    }),
  );
  return jobs.filter((job): job is Job => job !== undefined);
}
