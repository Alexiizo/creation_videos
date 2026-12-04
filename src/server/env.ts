// Loads .env (the keys) into process.env when it exists. The file itself is never read by Claude nor shown anywhere.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './workspace';

export function loadEnv(): void {
  const file = join(ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}
