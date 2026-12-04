// The Atelier listens on 127.0.0.1 only and trusts nothing it did not serve itself:
// - the Host header is checked on every request (DNS rebinding: a web page cannot reach the Atelier under its own name);
// - a secret token travels in a SameSite=Strict, HttpOnly cookie, given with the page and required by every other
//   request (another site can neither read it nor have the browser send it);
// - every change (POST, PUT, PATCH, DELETE) must also come from the Atelier's own origin, as JSON (CSRF).

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Request, RequestHandler } from 'express';
import { STATE_DIR } from './workspace';

const TOKEN_FILE = join(STATE_DIR, 'token');
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const TOKEN_BYTES = 32;
export const TOKEN_COOKIE = 'atelier';
const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The token survives restarts (the Atelier restarts itself when its code changes): an open page keeps working. */
export async function loadToken(): Promise<string> {
  try {
    const saved = (await readFile(TOKEN_FILE, 'utf8')).trim();
    if (TOKEN_PATTERN.test(saved)) return saved;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  await mkdir(STATE_DIR, { recursive: true });
  await writeFile(TOKEN_FILE, token, { mode: 0o600 });
  await chmod(TOKEN_FILE, 0o600);
  return token;
}

function cookieValue(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return undefined;
}

function sameToken(candidate: string | undefined, token: string): boolean {
  if (!candidate || candidate.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(token));
}

/** A page load: the only request accepted without the token, since it is the one that hands it out. */
function isPageLoad(req: Request): boolean {
  if (!SAFE_METHODS.has(req.method)) return false;
  const destination = req.headers['sec-fetch-dest'];
  if (destination) return destination === 'document';
  return (req.headers.accept ?? '').includes('text/html');
}

export function allowedHosts(port: number): string[] {
  return [`127.0.0.1:${port}`, `localhost:${port}`];
}

export function security(token: string, port: number): RequestHandler {
  const hosts = new Set(allowedHosts(port));
  const origins = new Set([...hosts].map((host) => `http://${host}`));
  return (req, res, next) => {
    if (!hosts.has(req.headers.host ?? '')) {
      res.status(421).type('text/plain').send('Hôte refusé.');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (!sameToken(cookieValue(req.headers.cookie, TOKEN_COOKIE), token)) {
      if (!isPageLoad(req)) {
        res.status(401).json({ error: 'Jeton absent : recharge la page de l’Atelier.' });
        return;
      }
      res.cookie(TOKEN_COOKIE, token, { httpOnly: true, sameSite: 'strict', path: '/' });
    }
    if (!SAFE_METHODS.has(req.method)) {
      if (!origins.has(req.headers.origin ?? '')) {
        res.status(403).json({ error: 'Origine refusée.' });
        return;
      }
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Seul le JSON est accepté.' });
        return;
      }
    }
    next();
  };
}
