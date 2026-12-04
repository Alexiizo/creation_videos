// The Atelier's side of the jobs: creates them, starts a queued job as soon as its lane is free, notices workers that
// died, stops and resumes jobs. Workers are detached processes: the runner only reads and writes job files.

import { readFile } from 'node:fs/promises';
import { nowIso } from '../../shared/schemas/common';
import type { Job, JobParams } from '../../shared/schemas/job';
import { errorMessage, HttpError } from '../errors';
import { killTree, pidAlive, spawnWorker } from './process';
import { isFinal, jobLogPath, LANE, type Lane, listJobs, newJob, readJob, writeJob } from './store';
import { jobTitle } from './titles';

const TICK_MS = 3000;
/** A job just started has this long to write its first state (its worker's pid). */
const STARTUP_MS = 45_000;
/**
 * A worker whose process is gone is dead. One whose process exists but has been silent this long is too: the pid now
 * belongs to another program. (Not shorter: a laptop waking from sleep shows old heartbeats for a moment.)
 */
const PID_REUSE_GUARD_MS = 30 * 60_000;
const LOG_TAIL_LINES = 12;

async function logTail(jobId: string): Promise<string> {
  try {
    const text = await readFile(jobLogPath(jobId), 'utf8');
    return text.trim().split('\n').slice(-LOG_TAIL_LINES).join('\n');
  } catch {
    return '';
  }
}

export class JobRunner {
  private chain: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly notify: (job: Job) => void) {}

  start(): void {
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    void this.tick();
  }

  stop(): void {
    clearInterval(this.timer);
  }

  /** Checks the running jobs and starts what can start. Never throws (it runs on a timer). */
  tick(): Promise<void> {
    return this.exclusive(() => this.schedule()).catch((error: unknown) =>
      console.error(`[jobs] ${errorMessage(error)}`),
    );
  }

  create(params: JobParams, extra: Partial<Job> = {}): Promise<Job> {
    return this.exclusive(async () => {
      const job = await this.save(newJob(params, await jobTitle(params), extra));
      await this.schedule();
      return readJob(job.id);
    });
  }

  /** "Arrêter": a running Claude job pauses (resumable); anything else is canceled. */
  stopJob(id: string): Promise<Job> {
    return this.exclusive(async () => {
      const before = await readJob(id);
      if (isFinal(before)) return before;
      if (before.status === 'running' && before.worker && this.isAlive(before)) await killTree(before.worker.pid);
      const job = await readJob(id);
      const claude = job.params.kind === 'claude' && before.status === 'running' ? job.claude : undefined;
      const stopped: Job = claude
        ? { ...job, status: 'paused', step: 'Arrêté', claude: { ...claude, pause: { reason: 'stopped' } } }
        : { ...job, status: 'canceled', step: 'Annulé', endedAt: nowIso() };
      const saved = await this.save({ ...stopped, worker: undefined });
      await this.schedule();
      return saved;
    });
  }

  /** "Reprendre": a paused Claude job goes back to the queue, and continues its own conversation. */
  resume(id: string): Promise<Job> {
    return this.exclusive(async () => {
      const job = await readJob(id);
      if (job.status !== 'paused') throw new HttpError(409, 'Ce travail n’est pas en pause.');
      const saved = await this.save({ ...job, status: 'queued', error: undefined, endedAt: undefined });
      await this.schedule();
      return saved;
    });
  }

  /** "Relancer": the same job again, from the start. */
  async retry(id: string): Promise<Job> {
    const job = await readJob(id);
    if (!isFinal(job)) throw new HttpError(409, 'Ce travail n’est pas terminé.');
    return this.create(job.params);
  }

  /** One scheduling pass at a time: two passes racing on the same files could start a job twice. */
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = this.chain.then(work);
    this.chain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async save(job: Job): Promise<Job> {
    const saved = await writeJob(job);
    this.notify(saved);
    return saved;
  }

  private isAlive(job: Job): boolean {
    if (!job.worker) return Date.now() - Date.parse(job.updatedAt) < STARTUP_MS;
    return pidAlive(job.worker.pid) && Date.now() - Date.parse(job.worker.heartbeat) < PID_REUSE_GUARD_MS;
  }

  private async schedule(): Promise<void> {
    const jobs = await listJobs();
    const busy = new Set<Lane>();
    for (const job of jobs.filter((j) => j.status === 'running')) {
      if (this.isAlive(job)) busy.add(LANE[job.params.kind]);
      else await this.interrupted(job, 'Interrompu (Atelier ou ordinateur fermé)');
    }
    const queued = jobs.filter((job) => job.status === 'queued').reverse();
    for (const job of queued) {
      const lane = LANE[job.params.kind];
      if (busy.has(lane)) continue;
      busy.add(lane);
      await this.launch(job);
    }
  }

  private async launch(job: Job): Promise<void> {
    const running = await this.save({ ...job, status: 'running', worker: undefined, step: 'Démarrage' });
    try {
      spawnWorker(running.id, () => void this.workerExited(running.id));
    } catch (error) {
      await this.save({ ...running, status: 'failed', error: errorMessage(error), endedAt: nowIso() });
    }
  }

  /** A worker that ends without writing its outcome crashed: say why, from its log. */
  private async workerExited(id: string): Promise<void> {
    await this.exclusive(async () => {
      const job = await readJob(id);
      if (job.status === 'running') await this.interrupted(job, `Le travail s’est arrêté net. ${await logTail(id)}`);
    });
    await this.tick();
  }

  private async interrupted(job: Job, reason: string): Promise<void> {
    if (job.params.kind === 'claude' && job.claude) {
      await this.save({
        ...job,
        status: 'paused',
        worker: undefined,
        error: reason,
        claude: { ...job.claude, pause: { reason: 'interrupted' } },
      });
      return;
    }
    await this.save({ ...job, status: 'failed', worker: undefined, error: reason, endedAt: nowIso() });
  }
}
