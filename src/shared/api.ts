// What the Atelier's API returns (types shared by the server and the interface). Requests are validated with zod on the
// server; responses are built by the server from validated data.

import type { VoiceLineTiming } from '../engine/timeline/types';
import type { Job } from './schemas/job';
import type { Mascot } from './schemas/mascot';
import type { Video } from './schemas/video';

/** A file of the workspace as the interface loads it: its URL (with a version, so a new render shows at once). */
export interface FileRef {
  url: string;
  updatedAt: string;
  bytes: number;
}

export interface VideoFiles {
  mp4?: FileRef;
  cover?: FileRef;
  stills?: FileRef;
}

export interface VideoSummary {
  id: string;
  title: string;
  mascot: string;
  lines: number;
  status: Video['status'];
  /** Lines whose voice is missing or out of date. */
  voiceMissing: number;
  files: VideoFiles;
  updatedAt: string;
  /** The file is invalid (written by hand or by Claude): what is wrong, in French. */
  error?: string;
}

export interface VideoDetail {
  video: Video;
  /** Version of the file: sent back on save, refused if the file changed in between (Claude, another tab). */
  rev: string;
  mascot: Mascot;
  voice: {
    /** Timings of the lines whose clip matches the saved text. */
    timings: Record<string, VoiceLineTiming>;
    missing: string[];
    /** URL of the voice folder, ending with "/". */
    base: string;
  };
  /** URL of the video's folder, ending with "/" (images are relative to it). */
  assetBase: string;
  files: VideoFiles;
  /** When the script or the voice last changed (a render older than this is out of date). */
  updatedAt: string;
}

export interface SavedVideo {
  video: Video;
  rev: string;
}

export interface MascotSummary {
  id: string;
  name: string;
  /** Absent when the file is invalid (see `error`). */
  mascot?: Mascot;
  sheets: Record<string, FileRef>;
  error?: string;
}

export interface MascotDetail {
  mascot: Mascot;
  rev: string;
  sheets: Record<string, FileRef>;
}

export type CheckStatus = 'ok' | 'warn' | 'error';

export interface HealthCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  /** What to do when it is not ok, in French. */
  fix?: string;
}

export interface Health {
  checks: HealthCheck[];
  version: string;
}

export interface KnowledgeEntry {
  path: string;
  title: string;
  group: 'Projet' | 'Playbooks';
  updatedAt: string;
  /** Claude, from the Atelier's panel, may change it (the vision and the roadmap are changed in development sessions). */
  editable: boolean;
}

export interface KnowledgeDoc {
  path: string;
  /** Markdown. */
  text: string;
}

export interface ClaudeStatus {
  available: boolean;
  /** The scope's conversation continues (a new request remembers the previous ones). */
  continues: boolean;
  /** The scope's latest requests, most recent first. */
  jobs: Job[];
}

/** Live events (Server-Sent Events on /api/events). */
export type AtelierEvent =
  | { type: 'job'; job: Job }
  | { type: 'change'; what: 'video' | 'render' | 'voice'; id: string }
  | { type: 'change'; what: 'mascot' | 'sheet'; id: string }
  | { type: 'change'; what: 'knowledge' };

export interface ApiError {
  error: string;
  details?: unknown;
}
