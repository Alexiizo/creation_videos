// Is everything ready? Shared by `npm run doctor` and the Atelier's "Réglages". Keys are only checked for presence:
// their value is never read here, never shown.

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { FONT_FILES } from '../engine/fonts';
import type { Health, HealthCheck } from '../shared/api';
import { findClaude } from './claude/binary';
import { errorMessage } from './errors';
import { FONTS_DIR, ROOT, STATE_DIR } from './workspace';

const MIN_NODE = [22, 12] as const;
const VERSION_TIMEOUT_MS = 10_000;
const EMOJI_FONT = join(ROOT, 'node_modules', '@fontsource', 'noto-color-emoji', 'index.css');
const execFileAsync = promisify(execFile);

function ok(id: string, label: string, detail: string): HealthCheck {
  return { id, label, status: 'ok', detail };
}

function nodeCheck(): HealthCheck {
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
  const recent = major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
  if (recent) return ok('node', 'Node.js', `version ${process.versions.node}`);
  return {
    id: 'node',
    label: 'Node.js',
    status: 'error',
    detail: `version ${process.versions.node}`,
    fix: `Installe Node ${MIN_NODE.join('.')} ou plus récent (nodejs.org), puis relance l’Atelier.`,
  };
}

async function chromiumCheck(): Promise<HealthCheck> {
  const { chromium } = await import('playwright');
  const path = chromium.executablePath();
  if (existsSync(path)) return ok('chromium', 'Navigateur de rendu', 'Chromium installé');
  return {
    id: 'chromium',
    label: 'Navigateur de rendu',
    status: 'error',
    detail: 'Chromium absent : les planches et les MP4 ne peuvent pas être rendus',
    fix: 'Lance « npm run setup ».',
  };
}

async function ffmpegCheck(): Promise<HealthCheck> {
  const { ffmpegBinary } = await import('../render/ffmpeg');
  try {
    if (existsSync(ffmpegBinary())) return ok('ffmpeg', 'ffmpeg', 'fourni par le projet');
  } catch (error) {
    return {
      id: 'ffmpeg',
      label: 'ffmpeg',
      status: 'error',
      detail: errorMessage(error),
      fix: 'Lance « npm install ».',
    };
  }
  return { id: 'ffmpeg', label: 'ffmpeg', status: 'error', detail: 'binaire absent', fix: 'Lance « npm install ».' };
}

async function claudeCheck(): Promise<HealthCheck> {
  const bin = findClaude();
  if (!bin) {
    return {
      id: 'claude',
      label: 'Claude Code',
      status: 'warn',
      detail: 'introuvable : le panneau Claude ne peut pas travailler',
      fix: 'Installe Claude Code, ou mets le chemin de « claude » dans ATELIER_CLAUDE (fichier .env).',
    };
  }
  try {
    const { stdout } = await execFileAsync(bin, ['--version'], { timeout: VERSION_TIMEOUT_MS, windowsHide: true });
    return ok('claude', 'Claude Code', `${stdout.trim()} — ${bin}`);
  } catch (error) {
    return {
      id: 'claude',
      label: 'Claude Code',
      status: 'warn',
      detail: `trouvé (${bin}) mais ne répond pas : ${errorMessage(error, 200)}`,
      fix: 'Ouvre un terminal et lance « claude » une fois pour vérifier qu’il est connecté.',
    };
  }
}

function voiceKeyCheck(): HealthCheck {
  if (process.env.ELEVENLABS_API_KEY?.trim()) return ok('elevenlabs', 'Clé ElevenLabs', 'présente (jamais affichée)');
  return {
    id: 'elevenlabs',
    label: 'Clé ElevenLabs',
    status: 'warn',
    detail: 'absente : la voix ne peut pas être générée (le reste fonctionne)',
    fix: 'Copie .env.example en .env et mets ta clé dans ELEVENLABS_API_KEY, puis relance l’Atelier.',
  };
}

function fontsCheck(): HealthCheck {
  const missing = FONT_FILES.map((f) => f.file).filter((file) => !existsSync(join(FONTS_DIR, file)));
  if (!existsSync(EMOJI_FONT)) missing.push('@fontsource/noto-color-emoji');
  if (missing.length === 0) return ok('fonts', 'Polices', 'toutes présentes');
  return {
    id: 'fonts',
    label: 'Polices',
    status: 'error',
    detail: `manquantes : ${missing.join(', ')}`,
    fix: 'Lance « npm install » ; les polices du dossier assets/fonts viennent du dépôt.',
  };
}

async function workspaceCheck(): Promise<HealthCheck> {
  const probe = join(STATE_DIR, `.probe-${process.pid}`);
  try {
    await mkdir(STATE_DIR, { recursive: true });
    await writeFile(probe, 'ok');
    await rm(probe);
    return ok('workspace', 'Dossier de travail', 'accessible en écriture');
  } catch (error) {
    return {
      id: 'workspace',
      label: 'Dossier de travail',
      status: 'error',
      detail: errorMessage(error, 300),
      fix: 'Vérifie les droits du dossier workspace/.',
    };
  }
}

async function version(): Promise<string> {
  const pkg: unknown = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  return typeof pkg === 'object' && pkg && 'version' in pkg ? String(pkg.version) : '?';
}

export async function checkHealth(): Promise<Health> {
  const checks = await Promise.all([
    nodeCheck(),
    chromiumCheck(),
    ffmpegCheck(),
    fontsCheck(),
    workspaceCheck(),
    claudeCheck(),
    voiceKeyCheck(),
  ]);
  return { checks, version: await version() };
}
