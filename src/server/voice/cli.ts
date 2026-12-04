// `npm run voice -- <video> [--line l3,l4] [--force]`: voices the lines without a valid clip (costs ElevenLabs credits).

import { parseArgs } from 'node:util';
import { loadEnv } from '../env';
import { generateVoice } from './generate';

const USAGE = 'Usage: npm run voice -- <video> [--line l3,l4] [--force]';

async function main(argv: string[]): Promise<void> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { line: { type: 'string' }, force: { type: 'boolean', default: false } },
  });
  const [videoId] = positionals;
  if (!videoId) throw new Error(USAGE);
  loadEnv();
  const only = values.line
    ?.split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const result = await generateVoice(videoId, {
    only,
    force: values.force,
    onLine: (id, i, total) => console.info(`  voix ${i + 1}/${total} : ${id}`),
  });
  console.info(`✓ ${result.generated.length} phrase(s) générée(s), ${result.kept.length} gardée(s).`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
