// What a Claude launched by the Atelier may do, per scope. It always runs in "dontAsk" mode: whatever is not allowed
// here is refused outright (a path outside the scope, "..", another video, a chained command "a ; b").

import type { ClaudeScope } from '../../shared/schemas/job';

/** Reading the keys is refused everywhere, whatever else is allowed. */
const SECRETS = ['Read(./.env)', 'Read(./.env.*)', 'Read(**/.env)', 'Read(**/.env.*)'];
const ALWAYS = ['Read', 'Glob', 'Grep', 'TodoWrite', 'WebSearch', 'WebFetch'];

export interface ScopeRights {
  /** Folders and files Claude may change (relative to the Atelier's root). */
  writable: string[];
  /** Exact commands Claude may run ("*" = any argument). */
  commands: string[];
}

export function scopeKey(scope: ClaudeScope): string {
  return scope.kind === 'video' ? `video-${scope.video}` : 'atelier';
}

export function describeScope(scope: ClaudeScope): string {
  return scope.kind === 'video' ? `la vidéo « ${scope.video} »` : 'tout l’Atelier';
}

export function scopeRights(scope: ClaudeScope): ScopeRights {
  if (scope.kind === 'video') {
    const id = scope.video;
    return {
      writable: [`workspace/videos/${id}/`],
      commands: [`npm run render -- stills ${id}`, `npm run render -- frame ${id} --at *`],
    };
  }
  return {
    writable: ['workspace/videos/', 'workspace/mascots/', 'knowledge/', 'docs/LECONS.md'],
    commands: ['npm run render -- stills *', 'npm run render -- frame *', 'npm run render -- sheet *'],
  };
}

/** Whether a Claude of `scope` may change the file at `path` (relative to the Atelier's root). */
export function mayWrite(scope: ClaudeScope, path: string): boolean {
  return scopeRights(scope).writable.some((allowed) =>
    allowed.endsWith('/') ? path.startsWith(allowed) : path === allowed,
  );
}

function pathRule(tool: 'Edit' | 'Write', path: string): string {
  return path.endsWith('/') ? `${tool}(./${path}**)` : `${tool}(./${path})`;
}

export function permissionArgs(scope: ClaudeScope): string[] {
  const rights = scopeRights(scope);
  const allowed = [
    ...ALWAYS,
    ...rights.writable.flatMap((path) => [pathRule('Edit', path), pathRule('Write', path)]),
    ...rights.commands.map((command) => `Bash(${command})`),
  ];
  return ['--permission-mode', 'dontAsk', '--allowedTools', ...allowed, '--disallowedTools', ...SECRETS];
}
