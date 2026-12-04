// Finds the Claude Code command line (claude): ATELIER_CLAUDE if set, then the PATH, the usual install folders, and
// finally the binary shipped inside the VS Code (or Cursor, Windsurf) extension — the newest version found.

import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

const EXE = process.platform === 'win32' ? 'claude.exe' : 'claude';
const EDITOR_DIRS = ['.vscode', '.vscode-server', '.vscode-insiders', '.cursor', '.windsurf'];
const EXTENSION = /^anthropic\.claude-code-(\d+)\.(\d+)\.(\d+)/;

function onPath(): string | undefined {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, EXE);
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function fromEditors(): string | undefined {
  const found: Array<{ bin: string; version: number[] }> = [];
  for (const dir of EDITOR_DIRS) {
    const root = join(homedir(), dir, 'extensions');
    if (!existsSync(root)) continue;
    for (const name of readdirSync(root)) {
      const match = EXTENSION.exec(name);
      if (!match) continue;
      const bin = join(root, name, 'resources', 'native-binary', EXE);
      if (existsSync(bin)) found.push({ bin, version: match.slice(1, 4).map(Number) });
    }
  }
  found.sort((a, b) => compareVersions(b.version, a.version));
  return found[0]?.bin;
}

/** The claude program, or undefined when Claude Code is not installed. */
export function findClaude(): string | undefined {
  const forced = process.env.ATELIER_CLAUDE?.trim();
  if (forced) return existsSync(forced) ? forced : undefined;
  const installed = [join(homedir(), '.local', 'bin', EXE), join(homedir(), '.claude', 'local', EXE)].find((path) =>
    existsSync(path),
  );
  return onPath() ?? installed ?? fromEditors();
}
