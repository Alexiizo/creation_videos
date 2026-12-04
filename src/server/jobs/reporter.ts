// How a worker tells the Atelier where its job is: steps, progress, outcome — written to the job file (coalesced, at
// most a few writes per second), with a heartbeat that proves the worker is alive.

import { nowIso } from '../../shared/schemas/common';
import { type Job, type JobStep, MAX_STEPS } from '../../shared/schemas/job';
import { writeJob } from './store';

const WRITE_EVERY_MS = 400;
export const HEARTBEAT_MS = 10_000;
const STEP_MAX = 600;
const CURRENT_STEP_MAX = 300;
/** Step kinds that also become "what is happening now". */
const CURRENT_KINDS: ReadonlySet<JobStep['kind']> = new Set(['info', 'tool', 'resume']);

export function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export class JobReporter {
  private job: Job;
  /** When the job first started: step times keep counting across a pause and its resume. */
  private readonly started: number;
  private writing: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;
  private readonly heartbeat: NodeJS.Timeout;
  private frozen = false;

  constructor(job: Job) {
    this.job = { ...job, worker: { pid: process.pid, heartbeat: nowIso() } };
    this.started = Date.parse(job.startedAt ?? '') || Date.now();
    this.heartbeat = setInterval(() => this.schedule(), HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  get current(): Job {
    return this.job;
  }

  /** Seconds since the job first started. */
  elapsed(): number {
    return Math.round((Date.now() - this.started) / 100) / 10;
  }

  step(kind: JobStep['kind'], text: string): void {
    const step: JobStep = { at: this.elapsed(), kind, text: oneLine(text, STEP_MAX) };
    const steps = [...this.job.steps, step].slice(-MAX_STEPS);
    this.job = { ...this.job, steps, ...(CURRENT_KINDS.has(kind) ? { step: oneLine(text, CURRENT_STEP_MAX) } : {}) };
    this.schedule();
  }

  progress(fraction: number, step?: string): void {
    const progress = Math.min(1, Math.max(0, fraction));
    this.job = { ...this.job, progress, ...(step ? { step: oneLine(step, CURRENT_STEP_MAX) } : {}) };
    this.schedule();
  }

  patch(changes: Partial<Job>): void {
    this.job = { ...this.job, ...changes };
    this.schedule();
  }

  /** Writes the final state now and stops the heartbeat. */
  async finish(changes: Partial<Job>): Promise<void> {
    clearInterval(this.heartbeat);
    this.job = { ...this.job, ...changes, endedAt: nowIso() };
    await this.flush();
  }

  /** After a stop request, the Atelier writes the final state itself: the worker must not overwrite it. */
  freeze(): void {
    this.frozen = true;
    clearInterval(this.heartbeat);
    if (this.timer) clearTimeout(this.timer);
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    await this.write();
  }

  private schedule(): void {
    if (this.frozen || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.write();
    }, WRITE_EVERY_MS);
  }

  /** Writes are chained: each one persists the latest state at the moment it runs, in order. */
  private write(): Promise<unknown> {
    this.writing = this.writing
      .then(() => {
        if (this.frozen) return undefined;
        return writeJob({ ...this.job, worker: { pid: process.pid, heartbeat: nowIso() } });
      })
      .catch((error: unknown) => console.error(`[job ${this.job.id}] write failed:`, error));
    return this.writing;
  }
}
