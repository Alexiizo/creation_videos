// Claude Code hooks of the project (.claude/settings.json). Plain Node, no dependency, never fails loudly.
//
// - `session-hook.mjs start` (SessionStart: startup, resume, clear, compact): prints the "Reprise" block of
//   docs/FEUILLE-DE-ROUTE.md — where the project stands and the next action — so that every session, on any machine,
//   however Claude is launched, knows what to do before Alexis says anything.
// - `session-hook.mjs` (UserPromptSubmit): what Alexis has open in the Atelier right now, the notes left for Claude, the
//   background jobs; and a reminder when the code changed since the roadmap's progress was last written down.
//
// Inside a job of the Atelier (ATELIER_JOB=1), only the Atelier's state is given: no development roadmap.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const STATE = join(ROOT, 'workspace', '.atelier');
const ROADMAP = join(ROOT, 'docs', 'FEUILLE-DE-ROUTE.md');
const IN_ATELIER_JOB = process.env.ATELIER_JOB === '1';
const STALE_AFTER_MS = 12 * 60 * 60 * 1000;
const RECENT_JOBS = 4;
const RECENT_ACTIONS = 5;
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const RESUME_START = '<!-- reprise:debut -->';
const RESUME_END = '<!-- reprise:fin -->';
const RESUME_FALLBACK_LINES = 40;
/** Work done without writing the progress down for this long gets a reminder. */
const PROGRESS_GRACE_MS = 30 * 60 * 1000;
const WATCHED = ['src', 'tests', 'scripts', 'knowledge', 'docs', 'CLAUDE.md', 'package.json', '.claude/settings.json'];

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

function ago(iso) {
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  return `il y a ${Math.round(minutes / 60)} h`;
}

// --- SessionStart: where the project stands -----------------------------------------------------------------------

function resumeBlock() {
  const text = readText(ROADMAP);
  if (!text) return ['[Reprise] docs/FEUILLE-DE-ROUTE.md introuvable : lis CLAUDE.md et docs/VISION.md.'];
  const start = text.indexOf(RESUME_START);
  const end = text.indexOf(RESUME_END);
  const block =
    start >= 0 && end > start
      ? text.slice(start + RESUME_START.length, end).trim()
      : text.slice(text.indexOf('## Avancement')).split('\n').slice(0, RESUME_FALLBACK_LINES).join('\n');
  return [
    "[Reprise] Projet : l'Atelier. Le dépôt est la seule mémoire : lis docs/VISION.md, docs/FEUILLE-DE-ROUTE.md",
    '(Avancement + journal des décisions) et docs/LECONS.md avant d’agir. État exact et prochaine action :',
    block,
  ];
}

// --- UserPromptSubmit: the Atelier right now ----------------------------------------------------------------------

function describeSession(session) {
  const parts = [`module ${session.module ?? '?'}`];
  if (session.project) parts.push(`projet « ${session.project} »`);
  if (session.video) parts.push(`vidéo « ${session.video} »`);
  if (session.line) parts.push(`phrase ${session.line}`);
  if (typeof session.time === 'number') parts.push(`${session.time.toFixed(1)} s`);
  const lines = [`[Atelier] ouvert (${ago(session.updatedAt)}) : ${parts.join(' › ')}`];
  if (session.selection) lines.push(`[Atelier] sélection : ${String(session.selection).slice(0, 300)}`);
  if (session.draft) lines.push(`[Atelier] Alexis est en train d'écrire : ${String(session.draft).slice(0, 300)}`);
  const actions = Array.isArray(session.recent) ? session.recent.slice(-RECENT_ACTIONS) : [];
  for (const action of actions) lines.push(`[Atelier] ${ago(action.at)} : ${action.what}`);
  return lines;
}

function videoNotes(videoId) {
  if (typeof videoId !== 'string' || !SLUG.test(videoId)) return [];
  const video = readJson(join(ROOT, 'workspace', 'videos', videoId, 'video.json'));
  if (!video || !Array.isArray(video.lines)) return [];
  return video.lines
    .filter((line) => typeof line.note === 'string' && line.note.trim() !== '')
    .map((line) => `[Atelier] note pour Claude (phrase ${line.id}) : ${line.note}`);
}

function recentJobs() {
  let files;
  try {
    files = readdirSync(join(STATE, 'jobs')).filter((name) => name.endsWith('.json'));
  } catch {
    return [];
  }
  const jobs = files
    .map((name) => readJson(join(STATE, 'jobs', name)))
    .filter((job) => job && typeof job.updatedAt === 'string')
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, RECENT_JOBS);
  return jobs.map((job) => {
    const detail = job.error ?? job.summary ?? job.step ?? '';
    return `[Atelier] travail ${job.title ?? job.kind} : ${job.status} (${ago(job.updatedAt)})${detail ? ` — ${String(detail).slice(0, 200)}` : ''}`;
  });
}

function atelierState() {
  const session = readJson(join(STATE, 'session.json'));
  const lines = [];
  if (session && typeof session.updatedAt === 'string' && Date.now() - Date.parse(session.updatedAt) < STALE_AFTER_MS) {
    lines.push(...describeSession(session), ...videoNotes(session.video));
  }
  return [...lines, ...recentJobs()];
}

/** Modification times of the project's own files (sources, tests, docs), the roadmap excepted. */
function changedSince(time) {
  const changed = [];
  const visit = (path) => {
    let info;
    try {
      info = statSync(path);
    } catch {
      return;
    }
    if (info.isDirectory()) {
      for (const name of readdirSync(path)) visit(join(path, name));
    } else if (path !== ROADMAP && info.mtimeMs > time) {
      changed.push(info.mtimeMs);
    }
  };
  for (const entry of WATCHED) visit(join(ROOT, entry));
  return changed;
}

function progressReminder() {
  let roadmap;
  try {
    roadmap = statSync(ROADMAP).mtimeMs;
  } catch {
    return [];
  }
  const changed = changedSince(roadmap + PROGRESS_GRACE_MS);
  if (changed.length === 0) return [];
  return [
    `[Avancement] ${changed.length} fichier(s) du projet modifié(s) depuis la dernière mise à jour de l'Avancement ` +
      `(${ago(new Date(roadmap).toISOString())}). Mets à jour docs/FEUILLE-DE-ROUTE.md (bloc « Reprise » : fait et ` +
      'vérifié, écrit mais pas vérifié, prochaine action précise) avant de finir ta réponse : une session peut ' +
      's’arrêter à tout moment et le dépôt est la seule mémoire.',
  ];
}

function main() {
  const event = process.argv[2] === 'start' ? 'start' : 'prompt';
  const output = [];
  if (event === 'start') {
    if (!IN_ATELIER_JOB) output.push(...resumeBlock());
  } else {
    output.push(...atelierState());
    if (!IN_ATELIER_JOB) output.push(...progressReminder());
  }
  if (output.length > 0) process.stdout.write(`${output.join('\n')}\n`);
}

main();
