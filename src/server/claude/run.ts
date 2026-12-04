// Runs a Claude job inside its worker: launches `claude -p` (confined), follows its live output, and ends the job as
// done — or paused (usage limit, stop, interruption, error) with the conversation kept, so that "Reprendre" continues
// exactly where it stopped (claude --resume) without redoing what is done.

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import type { ClaudeScope, ClaudeState, Job } from '../../shared/schemas/job';
import { errorMessage } from '../errors';
import { claudeEnv } from '../jobs/process';
import type { JobReporter } from '../jobs/reporter';
import type { TaskOutcome } from '../jobs/tasks';
import { paths, ROOT, STATE_DIR, safeJoin, toWorkspacePath, WORKSPACE } from '../workspace';
import { findClaude } from './binary';
import { writeConversation } from './conversations';
import { type PauseReason, restartPrompt, resumePrompt, systemPrompt } from './prompts';
import { permissionArgs } from './scope';
import { describeTool, interpretLine, isDenial, isUsageLimit, type StreamEvent } from './stream';

/** A request that runs longer is stopped (and stays resumable). */
const MAX_DURATION_MS = 90 * 60 * 1000;
const NOISE_LINES = 20;
const LOST_CONVERSATION = /no conversation found|session.*not found/i;

const RESUME_TITLE: Record<PauseReason, string> = {
  limit: 'Reprise après la limite du forfait',
  interrupted: 'Reprise après la coupure',
  stopped: 'Reprise après l’arrêt',
  error: 'Reprise après l’erreur',
};

type ClaudeParams = Extract<Job['params'], { kind: 'claude' }>;
type ResultEvent = Extract<StreamEvent, { type: 'result' }>;

interface Attempt {
  prompt: string;
  sessionId: string;
  /** Continue an existing conversation (--resume) rather than create it (--session-id). */
  resume: boolean;
}

interface RunResult {
  result?: ResultEvent;
  started: boolean;
  resetsAt?: number;
  noise: string[];
  timedOut: boolean;
}

function claudeJob(job: Job): { params: ClaudeParams; state: ClaudeState } {
  if (job.params.kind !== 'claude' || !job.claude) throw new Error(`Job ${job.id} is not a Claude job`);
  return { params: job.params, state: job.claude };
}

function firstMessage(params: ClaudeParams): string {
  return params.context
    ? `${params.prompt}\n\n— Ce que voit Alexis dans l'Atelier en envoyant sa demande : ${params.context}.`
    : params.prompt;
}

function commandArgs(scope: ClaudeScope, attempt: Attempt): string[] {
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    // Only the project's settings (its hook): the user's global rules must not widen what this Claude may do.
    '--setting-sources',
    'project',
    '--strict-mcp-config',
    ...permissionArgs(scope),
    '--append-system-prompt',
    systemPrompt(scope),
    ...(attempt.resume ? ['--resume', attempt.sessionId] : ['--session-id', attempt.sessionId]),
  ];
}

class StreamFollower {
  private readonly tools = new Map<string, string>();
  readonly run: RunResult = { started: false, noise: [], timedOut: false };

  constructor(private readonly reporter: JobReporter) {}

  handle(event: StreamEvent): void {
    switch (event.type) {
      case 'init':
        this.run.started = true;
        this.reporter.step('info', `Claude démarre (${event.model})`);
        return;
      case 'text':
        this.reporter.step('text', event.text);
        return;
      case 'tool': {
        const description = describeTool(event.name, event.input, ROOT);
        this.tools.set(event.id, description);
        this.reporter.step('tool', description);
        return;
      }
      case 'tool-result':
        if (event.isError) this.toolFailed(event.id, event.text);
        return;
      case 'result':
        this.run.result = event;
        return;
      case 'rate-limit':
        if (event.status === 'rejected') this.run.resetsAt = event.resetsAt;
        return;
      case 'noise':
        this.noise(event.text);
        return;
    }
  }

  noise(text: string): void {
    this.run.noise = [...this.run.noise, text].slice(-NOISE_LINES);
  }

  private toolFailed(id: string, text: string): void {
    const description = this.tools.get(id) ?? 'une action';
    if (isDenial(text)) this.reporter.step('denied', `Refusé : ${description}`);
    else this.reporter.step('error', `Échec : ${description} — ${text.split('\n')[0] ?? ''}`);
  }
}

function launch(bin: string, scope: ClaudeScope, attempt: Attempt, reporter: JobReporter): Promise<RunResult> {
  const follower = new StreamFollower(reporter);
  const child = spawn(bin, commandArgs(scope, attempt), {
    cwd: ROOT,
    env: claudeEnv(),
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdin.on('error', (error) => follower.noise(`stdin: ${error.message}`));
  child.stdin.end(attempt.prompt);
  createInterface({ input: child.stdout, crlfDelay: Number.POSITIVE_INFINITY }).on('line', (line) => {
    for (const event of interpretLine(line)) follower.handle(event);
  });
  createInterface({ input: child.stderr, crlfDelay: Number.POSITIVE_INFINITY }).on('line', (line) => {
    if (line.trim()) follower.noise(line.trim());
  });
  const timer = setTimeout(() => {
    follower.run.timedOut = true;
    child.kill('SIGTERM');
  }, MAX_DURATION_MS);
  return new Promise((resolve, reject) => {
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(`Claude n'a pas pu démarrer : ${error.message}`));
    });
    child.on('close', () => {
      clearTimeout(timer);
      resolve(follower.run);
    });
  });
}

/** A copy of the video before Claude touches it ("Annuler cette demande"). */
async function backupVideo(job: Job, scope: ClaudeScope): Promise<string | undefined> {
  if (scope.kind !== 'video') return undefined;
  const target = join(STATE_DIR, 'history', `${job.id}.video.json`);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(paths.video(scope.video), target);
  return toWorkspacePath(target);
}

/** A request that changed nothing has nothing to undo: its copy is dropped (no "Annuler cette demande"). */
async function keepBackupIfChanged(state: ClaudeState, scope: ClaudeScope): Promise<ClaudeState> {
  if (!state.backup || scope.kind !== 'video') return state;
  const backup = safeJoin(WORKSPACE, state.backup);
  try {
    const [before, after] = await Promise.all([readFile(backup, 'utf8'), readFile(paths.video(scope.video), 'utf8')]);
    if (before !== after) return state;
  } catch (error) {
    console.warn(`[claude] copy kept (cannot compare): ${errorMessage(error, 300)}`);
    return state;
  }
  await rm(backup, { force: true });
  return { ...state, backup: undefined };
}

function paused(state: ClaudeState, reason: PauseReason, error: string, resumeAt?: string): TaskOutcome {
  return { status: 'paused', error, step: 'En pause', claude: { ...state, pause: { reason, resumeAt } } };
}

function outcome(run: RunResult, state: ClaudeState): TaskOutcome {
  const stats: ClaudeState = {
    ...state,
    pause: undefined,
    costUsd: (state.costUsd ?? 0) + (run.result?.costUsd ?? 0),
    turns: (state.turns ?? 0) + (run.result?.turns ?? 0),
  };
  if (run.result && !run.result.isError) {
    return { status: 'done', summary: run.result.text.trim() || 'C’est fait.', step: 'Terminé', claude: stats };
  }
  const text = run.result?.text || run.noise.join('\n');
  if (run.resetsAt !== undefined || isUsageLimit(text)) {
    const resumeAt = run.resetsAt ? new Date(run.resetsAt * 1000).toISOString() : undefined;
    return paused(
      stats,
      'limit',
      'Limite du forfait Claude atteinte : « Reprendre » quand elle est renouvelée.',
      resumeAt,
    );
  }
  if (run.timedOut) {
    return paused(stats, 'error', 'Trop long : arrêté au bout de 90 min. « Reprendre » continue là où il en était.');
  }
  return paused(stats, 'error', `Claude s'est arrêté : ${text.slice(-800) || 'sans explication'}`);
}

export async function runClaudeJob(job: Job, reporter: JobReporter): Promise<TaskOutcome> {
  const { params, state } = claudeJob(job);
  const bin = findClaude();
  if (!bin) {
    return {
      status: 'failed',
      error: 'Claude Code est introuvable : installe-le (ou mets son chemin dans ATELIER_CLAUDE, fichier .env).',
    };
  }
  const pause = state.pause;
  let attempt: Attempt;
  if (pause) {
    reporter.step('resume', RESUME_TITLE[pause.reason]);
    reporter.patch({ claude: { ...state, pause: undefined, resumes: state.resumes + 1 } });
    attempt = { prompt: resumePrompt(pause.reason, params.scope), sessionId: state.sessionId, resume: true };
  } else {
    const backup = await backupVideo(job, params.scope);
    if (backup) reporter.patch({ claude: { ...state, backup } });
    attempt = { prompt: firstMessage(params), sessionId: state.sessionId, resume: state.continues };
  }
  let run = await launch(bin, params.scope, attempt, reporter);
  if (!run.started && attempt.resume && LOST_CONVERSATION.test(run.noise.join('\n'))) {
    reporter.step('info', 'La conversation d’avant est perdue : je repars de ta demande, en gardant ce qui est fait');
    const sessionId = randomUUID();
    reporter.patch({ claude: { ...claudeJob(reporter.current).state, sessionId, continues: false } });
    await writeConversation(params.scope, sessionId);
    const prompt = pause ? restartPrompt(params.prompt, params.scope) : firstMessage(params);
    run = await launch(bin, params.scope, { prompt, sessionId, resume: false }, reporter);
  }
  const result = outcome(run, claudeJob(reporter.current).state);
  if (result.status === 'done' && result.claude) result.claude = await keepBackupIfChanged(result.claude, params.scope);
  return result;
}
