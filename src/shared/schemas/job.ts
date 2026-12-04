// Background jobs (renders, voice, Claude). One JSON file per job in workspace/.atelier/jobs/: written by the detached
// worker that runs it, watched by the server, read by the Claude Code session hook (scripts/session-hook.mjs reads
// `updatedAt`, `title`, `status`, `error`, `summary`, `step`: keep those names).

import { z } from 'zod';
import { IsoDate, Slug } from './common';

export const JOB_ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
export const JobId = z.string().regex(JOB_ID_PATTERN);

const LineId = z.string().regex(/^[a-z0-9-]{1,24}$/);

/** Steps kept per job (a long Claude job can take hundreds of actions: the last ones matter). */
export const MAX_STEPS = 400;
export const MAX_PROMPT = 4000;

export const JOB_STATUSES = ['queued', 'running', 'paused', 'done', 'failed', 'canceled'] as const;
export const JobStatus = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatus>;

/** A job in one of these statuses never changes by itself. */
export const FINAL_STATUSES: ReadonlySet<JobStatus> = new Set(['done', 'failed', 'canceled']);
/** Waiting for its turn or working (a paused job waits for Alexis). */
export const ACTIVE_STATUSES: ReadonlySet<JobStatus> = new Set(['queued', 'running']);

export const STEP_KINDS = ['info', 'tool', 'text', 'denied', 'error', 'resume'] as const;
export const JobStep = z.object({
  /** Seconds since the job started. */
  at: z.number().min(0),
  kind: z.enum(STEP_KINDS),
  text: z.string().max(600),
});
export type JobStep = z.infer<typeof JobStep>;

/** Where Claude works: the whole Atelier, or one video (it may then only change that video). */
export const ClaudeScope = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('atelier') }),
  z.object({ kind: z.literal('video'), video: Slug }),
]);
export type ClaudeScope = z.infer<typeof ClaudeScope>;

export const JobParams = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('stills'), video: Slug }),
  z.object({ kind: z.literal('video'), video: Slug }),
  z.object({ kind: z.literal('sheets'), mascot: Slug }),
  z.object({
    kind: z.literal('voice'),
    video: Slug,
    lines: z.array(LineId).min(1).max(40).optional(),
    force: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal('claude'),
    scope: ClaudeScope,
    prompt: z.string().trim().min(1).max(MAX_PROMPT),
    /** What Alexis was looking at when asking (built by the server from the Atelier's state, never sent as is). */
    context: z.string().max(2000).optional(),
  }),
]);
export type JobParams = z.infer<typeof JobParams>;
/** Job parameters as a client sends them (defaults not filled in yet). */
export type JobParamsInput = z.input<typeof JobParams>;
export type JobKind = JobParams['kind'];

export const PAUSE_REASONS = ['limit', 'interrupted', 'stopped', 'error'] as const;

export const ClaudeState = z.object({
  /** The Claude Code conversation (resumable with --resume). */
  sessionId: z.uuid(),
  /** Whether this job continues the scope's previous conversation (vs. a fresh one). */
  continues: z.boolean(),
  resumes: z.number().int().min(0).default(0),
  pause: z
    .object({
      reason: z.enum(PAUSE_REASONS),
      /** When Claude's usage limit resets, if Claude said so. */
      resumeAt: IsoDate.optional(),
    })
    .optional(),
  /** Copy of the video taken before Claude started ("undo this request"), relative to the workspace. */
  backup: z.string().max(300).optional(),
  costUsd: z.number().min(0).optional(),
  turns: z.number().int().min(0).optional(),
});
export type ClaudeState = z.infer<typeof ClaudeState>;

export const Job = z.object({
  version: z.literal(1).default(1),
  id: JobId,
  title: z.string().min(1).max(160),
  params: JobParams,
  status: JobStatus,
  createdAt: IsoDate,
  updatedAt: IsoDate,
  startedAt: IsoDate.optional(),
  endedAt: IsoDate.optional(),
  /** The detached process running the job; `heartbeat` proves it is still this job's process. */
  worker: z.object({ pid: z.number().int().positive(), heartbeat: IsoDate }).optional(),
  progress: z.number().min(0).max(1).optional(),
  /** What is happening right now, in a few words. */
  step: z.string().max(300).optional(),
  steps: z.array(JobStep).max(MAX_STEPS).default([]),
  /** The outcome in French (Claude's answer, "MP4 prêt"...). */
  summary: z.string().max(6000).optional(),
  error: z.string().max(3000).optional(),
  /** Files produced, relative to the workspace (e.g. "videos/demo/render/demo.mp4"). */
  outputs: z.array(z.string().max(300)).max(20).default([]),
  claude: ClaudeState.optional(),
});
export type Job = z.infer<typeof Job>;

/** What the Atelier sends to start a job. */
export const NewJob = z.object({ params: JobParams });
