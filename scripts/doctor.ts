// `npm run doctor` (and the last step of `npm run setup`): is this machine ready for the Atelier? The same checks as the
// Atelier's "Réglages" screen, printed with what to do. Exits with 1 when something blocks.

import { loadEnv } from '../src/server/env';
import { checkHealth } from '../src/server/health';
import type { HealthCheck } from '../src/shared/api';

const MARK: Record<HealthCheck['status'], string> = { ok: '✓', warn: '⚠', error: '✗' };

function report(check: HealthCheck): string {
  const lines = [`${MARK[check.status]} ${check.label} — ${check.detail}`];
  if (check.status !== 'ok' && check.fix) lines.push(`    → ${check.fix}`);
  return lines.join('\n');
}

async function main(): Promise<void> {
  loadEnv();
  const health = await checkHealth();
  process.stdout.write(`L’Atelier ${health.version} — diagnostic\n\n${health.checks.map(report).join('\n')}\n\n`);
  const errors = health.checks.filter((check) => check.status === 'error').length;
  const warnings = health.checks.filter((check) => check.status === 'warn').length;
  if (errors > 0) {
    process.stdout.write(`${errors} problème(s) bloquant(s) : corrige-les puis relance « npm run doctor ».\n`);
    process.exitCode = 1;
  } else if (warnings > 0) {
    process.stdout.write('Prêt (avec des réglages à finir, voir ⚠). Lance « npm start ».\n');
  } else {
    process.stdout.write('Tout est prêt. Lance « npm start ».\n');
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`Le diagnostic a échoué : ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
