// The Atelier: `npm start` → http://127.0.0.1:5173. One local server (Express) for the API, the workspace files and
// the interface (Vite in middleware mode: the page reloads by itself when its code changes).

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { apiRouter } from './api';
import { loadEnv } from './env';
import { errorMessage } from './errors';
import { EventHub, type FileChange, watchFiles } from './events';
import { errorHandler, fontFiles, workspaceFiles } from './http';
import { JobRunner } from './jobs/runner';
import { readJob } from './jobs/store';
import { allowedHosts, loadToken, security } from './security';
import { ROOT, STATE_DIR } from './workspace';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 5173;
const BODY_LIMIT = '2mb';
const OPENED_FILE = join(STATE_DIR, 'browser-opened');

function port(): number {
  const value = Number(process.env.ATELIER_PORT || DEFAULT_PORT);
  if (!Number.isInteger(value) || value < 1024 || value > 65535) {
    throw new Error(`ATELIER_PORT invalide (${process.env.ATELIER_PORT}) : un nombre entre 1024 et 65535.`);
  }
  return value;
}

function listen(server: Server, portNumber: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        reject(
          new Error(
            `Le port ${portNumber} est déjà pris : l’Atelier tourne peut-être déjà (http://${HOST}:${portNumber}). ` +
              'Sinon, choisis un autre port avec ATELIER_PORT dans .env.',
          ),
        );
      } else reject(error);
    });
    server.listen(portNumber, HOST, () => resolve());
  });
}

/**
 * Opens the Atelier in the browser once per `npm start` (not at every automatic restart: those keep the same parent
 * process). ATELIER_OPEN=0 in .env turns it off.
 */
async function openBrowserOnce(url: string): Promise<void> {
  if (process.env.ATELIER_OPEN === '0') return;
  const marker = String(process.ppid);
  const previous = existsSync(OPENED_FILE) ? await readFile(OPENED_FILE, 'utf8') : '';
  if (previous === marker) return;
  await writeFile(OPENED_FILE, marker);
  const [command, args] =
    process.platform === 'win32'
      ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  execFile(command, args, { windowsHide: true }, (error) => {
    if (error) console.info(`  (Ouvre-le toi-même : ${url})`);
  });
}

function relay(hub: EventHub, runner: JobRunner): (change: FileChange) => void {
  return (change) => {
    if (change.type === 'change') {
      hub.send(change);
      return;
    }
    readJob(change.id)
      .then((job) => {
        hub.send({ type: 'job', job });
        if (job.status !== 'running' && job.status !== 'queued') void runner.tick();
      })
      .catch((error: unknown) => console.warn(`[jobs] ${change.id}: ${errorMessage(error)}`));
  };
}

async function main(): Promise<void> {
  loadEnv();
  const portNumber = port();
  const token = await loadToken();
  const hub = new EventHub();
  const runner = new JobRunner((job) => hub.send({ type: 'job', job }));

  const app = express();
  app.disable('x-powered-by');
  app.use(security(token, portNumber));
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use('/api', apiRouter({ runner, hub }));
  app.use('/workspace', workspaceFiles());
  app.use('/fonts', fontFiles());

  // Listen first: if the port is taken, nothing else has started (and the process can end).
  const server = createServer(app);
  await listen(server, portNumber);
  const vite = await createViteServer({
    configFile: join(ROOT, 'vite.config.ts'),
    appType: 'spa',
    server: {
      middlewareMode: true,
      hmr: { server },
      allowedHosts: allowedHosts(portNumber).map((host) => host.split(':')[0] ?? host),
    },
  });
  app.use(vite.middlewares);
  app.use(errorHandler);
  runner.start();
  const stopWatching = watchFiles(relay(hub, runner));
  const url = `http://${HOST}:${portNumber}`;
  console.info(`\n  L’Atelier est ouvert : ${url}\n`);
  await openBrowserOnce(url);

  const shutdown = async (): Promise<void> => {
    stopWatching();
    runner.stop();
    hub.close();
    await vite.close();
    server.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

main().catch((error: unknown) => {
  console.error(`\n  L’Atelier n’a pas pu démarrer : ${errorMessage(error)}\n`);
  process.exit(1);
});
