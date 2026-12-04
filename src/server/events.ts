// Live events for the interface (Server-Sent Events): job progress, and files changed by Claude, a job or another
// tab — the Atelier shows the change at once, without reloading.

import { type FSWatcher, mkdirSync, watch } from 'node:fs';
import { join, sep } from 'node:path';
import type { Request, Response } from 'express';
import type { AtelierEvent } from '../shared/api';
import { JobId } from '../shared/schemas/job';
import { JOBS_DIR } from './jobs/store';
import { DOCS_DIR, KNOWLEDGE_DIR } from './store/knowledge';
import { WORKSPACE } from './workspace';

const HEARTBEAT_MS = 25_000;
const RETRY_MS = 2000;
/** Several writes of the same file in a row (atomic write, Claude's edits) make one event. */
const DEBOUNCE_MS = 120;

export class EventHub {
  private readonly clients = new Set<Response>();
  private readonly heartbeat: NodeJS.Timeout;

  constructor() {
    this.heartbeat = setInterval(() => this.write(': ping\n\n'), HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  connect(req: Request, res: Response): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(`retry: ${RETRY_MS}\n\n`);
    this.clients.add(res);
    req.on('close', () => this.clients.delete(res));
  }

  send(event: AtelierEvent): void {
    this.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  close(): void {
    clearInterval(this.heartbeat);
    for (const client of this.clients) client.end();
    this.clients.clear();
  }

  private write(payload: string): void {
    for (const client of this.clients) client.write(payload);
  }
}

/** What changed on disk: a job file (read it to send the job), or something the interface reloads. */
export type FileChange = { type: 'job-file'; id: string } | Extract<AtelierEvent, { type: 'change' }>;

const VIDEO_FILE = /^([a-z0-9][a-z0-9-]*)\/(video\.json|render\/[^/]+|voice\/manifest\.json)$/;
const MASCOT_FILE = /^([a-z0-9][a-z0-9-]*)(\.json|\.sheet-[a-z0-9-]+\.png)$/;
const MARKDOWN = /^[A-Za-z0-9-]+\.md$/;

function videoChange(path: string): FileChange | undefined {
  const match = VIDEO_FILE.exec(path);
  if (!match?.[1] || !match[2]) return undefined;
  const what = match[2] === 'video.json' ? 'video' : match[2].startsWith('render/') ? 'render' : 'voice';
  return { type: 'change', what, id: match[1] };
}

function debounced(emit: (change: FileChange) => void): (change: FileChange | undefined) => void {
  const timers = new Map<string, NodeJS.Timeout>();
  return (change) => {
    if (!change) return;
    const key = JSON.stringify(change);
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        emit(change);
      }, DEBOUNCE_MS),
    );
  };
}

function watchDir(dir: string, recursive: boolean, onFile: (path: string) => void): FSWatcher {
  mkdirSync(dir, { recursive: true });
  const watcher = watch(dir, { recursive }, (_event, file) => {
    if (file && !file.endsWith('.tmp')) onFile(file.split(sep).join('/'));
  });
  watcher.on('error', (error) => console.error(`[watch] ${dir}: ${error.message}`));
  return watcher;
}

/** Watches what the interface shows; returns a function that stops watching. */
export function watchFiles(emit: (change: FileChange) => void): () => void {
  const changed = debounced(emit);
  const watchers = [
    watchDir(JOBS_DIR, false, (file) => {
      const id = file.endsWith('.json') ? file.slice(0, -'.json'.length) : '';
      if (JobId.safeParse(id).success) changed({ type: 'job-file', id });
    }),
    watchDir(join(WORKSPACE, 'videos'), true, (file) => changed(videoChange(file))),
    watchDir(join(WORKSPACE, 'mascots'), false, (file) => {
      const [, id, kind] = MASCOT_FILE.exec(file) ?? [];
      if (id) changed({ type: 'change', what: kind === '.json' ? 'mascot' : 'sheet', id });
    }),
    ...[DOCS_DIR, KNOWLEDGE_DIR].map((dir) =>
      watchDir(dir, false, (file) => {
        if (MARKDOWN.test(file)) changed({ type: 'change', what: 'knowledge' });
      }),
    ),
  ];
  return () => {
    for (const watcher of watchers) watcher.close();
  };
}
