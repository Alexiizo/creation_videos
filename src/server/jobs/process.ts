// Processes behind the jobs: each job runs in its own DETACHED worker, so that restarting the Atelier (it restarts by
// itself when its code changes) never interrupts a render or a Claude job in progress.

import { execFile, spawn } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { ROOT } from '../workspace';
import { jobLogPath } from './store';

const WORKER = join(ROOT, 'src', 'server', 'jobs', 'worker.ts');
/** After SIGTERM, how long a worker has to stop cleanly (close Chromium, let Claude save) before SIGKILL. */
const GRACE_MS = 6000;
const POLL_MS = 150;

/** Variables of a Claude Code session that may have started the Atelier: a Claude launched by a job is independent. */
const INHERITED_PREFIXES = [
  'CLAUDECODE',
  'CLAUDE_CODE_',
  'CLAUDE_PID',
  'CLAUDE_AGENT_SDK',
  'CLAUDE_EFFORT',
  'AI_AGENT',
];
/** The Atelier's own secrets: never visible to a Claude launched by a job. */
export const ATELIER_SECRETS = ['ELEVENLABS_API_KEY'];
/** Tells the project's hooks (scripts/session-hook.mjs) that this Claude is a job, not a development session. */
const ATELIER_JOB_FLAG = 'ATELIER_JOB';

const execFileAsync = promisify(execFile);

export function workerEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !INHERITED_PREFIXES.some((prefix) => name.startsWith(prefix))),
  );
}

/** Environment of a Claude process: the worker's, without the Atelier's secrets, marked as a job. */
export function claudeEnv(): NodeJS.ProcessEnv {
  const env = workerEnv();
  for (const name of ATELIER_SECRETS) delete env[name];
  env[ATELIER_JOB_FLAG] = '1';
  return env;
}

/**
 * Starts the worker of a job, detached from the Atelier; returns its pid. Its output goes to <job>.log. `onExit` is
 * called if the worker ends while this Atelier is still running (a restarted Atelier finds out from the job file).
 */
export function spawnWorker(jobId: string, onExit: (code: number | null) => void): number {
  const log = openSync(jobLogPath(jobId), 'a');
  try {
    const child = spawn(process.execPath, ['--import', 'tsx', WORKER, jobId], {
      cwd: ROOT,
      detached: true,
      stdio: ['ignore', log, log],
      env: workerEnv(),
      windowsHide: true,
    });
    child.on('error', (error) => console.error(`[jobs] worker ${jobId}: ${error.message}`));
    child.on('exit', (code) => onExit(code));
    child.unref();
    if (child.pid === undefined) throw new Error(`Le travail ${jobId} n'a pas pu démarrer`);
    return child.pid;
  } finally {
    closeSync(log);
  }
}

export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
  }
}

/** Stops a worker and everything it started (Chromium, ffmpeg, Claude). */
export async function killTree(pid: number): Promise<void> {
  if (process.platform === 'win32') {
    try {
      await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
    } catch (error) {
      if (pidAlive(pid)) throw error;
    }
    return;
  }
  signalGroup(pid, 'SIGTERM');
  const deadline = Date.now() + GRACE_MS;
  while (pidAlive(pid) && Date.now() < deadline) await delay(POLL_MS);
  if (pidAlive(pid)) signalGroup(pid, 'SIGKILL');
}
