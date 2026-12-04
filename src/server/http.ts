// HTTP plumbing: the workspace files the interface may load, the fonts, and the error handler that explains every
// failure in French (never a stack trace in the page).

import { join } from 'node:path';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from './errors';
import { FONTS_DIR, InvalidDataError, NotFoundError, ROOT, safeJoin, WORKSPACE } from './workspace';

const EMOJI_DIR = join(ROOT, 'node_modules', '@fontsource', 'noto-color-emoji');
const SLUG = '[a-z0-9][a-z0-9-]*';
/** The only workspace files served: never .atelier/, never outreach/, never a JSON file. */
const SERVABLE = [
  new RegExp(`^videos/${SLUG}/assets/[\\w.-]+(/[\\w.-]+)*\\.(png|jpe?g|webp|gif|svg)$`),
  new RegExp(`^videos/${SLUG}/render/[\\w.-]+\\.(mp4|png)$`),
  new RegExp(`^videos/${SLUG}/voice/[\\w.-]+\\.mp3$`),
  new RegExp(`^mascots/${SLUG}\\.sheet-${SLUG}\\.png$`),
];

function servable(path: string): boolean {
  const segments = path.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) return false;
  return SERVABLE.some((pattern) => pattern.test(path));
}

export function workspaceFiles(): RequestHandler {
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let path: string;
    try {
      path = decodeURIComponent(req.path).replace(/^\//, '');
    } catch {
      res.status(400).json({ error: 'Adresse de fichier invalide.' });
      return;
    }
    if (!servable(path)) {
      res.status(404).json({ error: 'Fichier introuvable.' });
      return;
    }
    res.sendFile(safeJoin(WORKSPACE, path), { dotfiles: 'deny', headers: { 'Cache-Control': 'no-cache' } }, (error) => {
      if (error && !res.headersSent) res.status(404).json({ error: 'Fichier introuvable.' });
    });
  };
}

/** The fonts of the engine (the live preview draws exactly like the render). */
export function fontFiles(): express.Router {
  const router = express.Router();
  const options = { fallthrough: false, dotfiles: 'deny' as const, maxAge: '1d' };
  router.use('/emoji', express.static(EMOJI_DIR, options));
  router.use('/', express.static(FONTS_DIR, options));
  return router;
}

interface Explained {
  status: number;
  error: string;
  details?: unknown;
}

function explain(error: unknown): Explained {
  if (error instanceof HttpError) return { status: error.status, error: error.message, details: error.details };
  if (error instanceof ZodError) {
    const issues = error.issues.map((issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`);
    return { status: 400, error: `Données refusées :\n- ${issues.join('\n- ')}`, details: error.issues };
  }
  if (error instanceof NotFoundError) return { status: 404, error: 'Introuvable.' };
  if (error instanceof InvalidDataError) return { status: 422, error: error.message };
  if (error instanceof SyntaxError) return { status: 400, error: 'JSON illisible.' };
  return { status: 500, error: error instanceof Error ? error.message : String(error) };
}

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) return next(error);
  const { status, error: message, details } = explain(error);
  if (status >= 500) console.error(`[api] ${req.method} ${req.originalUrl}`, error);
  res.status(status).json({ error: message, details });
};
