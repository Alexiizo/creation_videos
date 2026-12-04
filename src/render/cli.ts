// Render command line: `npm run render -- <command> <id> [options]`.
//   sheet <mascot>                              mascot contact sheets → workspace/mascots/<mascot>.sheet-*.png
//   stills <video> [--at t1,t2] [--no-zones]    video contact sheet → workspace/videos/<video>/render/stills.png
//   frame <video> --at t [--no-zones]           full frames → workspace/videos/<video>/render/frame-<t>.png
//   video <video>                               the MP4 → workspace/videos/<video>/render/<video>.mp4 (+ cover.png)

import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../server/workspace';
import { renderFrames, renderSheets, renderStills } from './tasks';
import { renderVideo } from './video';

const USAGE = [
  'Usage: npm run render -- <command> <id> [options]',
  '  sheet <mascot>',
  '  stills <video> [--at 0,1.5,3] [--no-zones]',
  '  frame <video> --at 1.5 [--no-zones]',
  '  video <video>',
].join('\n');

function parseTimes(value: string | undefined): number[] | undefined {
  if (!value) return undefined;
  const times = value.split(',').map((v) => Number(v.trim()));
  if (times.some((t) => !Number.isFinite(t) || t < 0)) throw new Error(`Invalid times: ${value}`);
  return times;
}

function report(files: readonly string[]): void {
  for (const file of files) console.info(`✓ ${relative(ROOT, file)}`);
}

async function video(id: string): Promise<void> {
  const started = Date.now();
  const result = await renderVideo(id, (frames, total) => {
    process.stdout.write(`\r  ${Math.round((100 * frames) / total)} % (${frames}/${total} images)`);
  });
  process.stdout.write('\n');
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.info(`✓ ${relative(ROOT, result.file)} — ${result.duration.toFixed(1)} s de vidéo en ${seconds} s`);
}

async function main(argv: string[]): Promise<void> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { at: { type: 'string' }, 'no-zones': { type: 'boolean', default: false } },
  });
  const [command, id] = positionals;
  const times = parseTimes(values.at);
  const zones = !values['no-zones'];
  if (command === 'sheet' && id) return report(await renderSheets(id));
  if (command === 'stills' && id) return report([await renderStills(id, times, zones)]);
  if (command === 'frame' && id && times) return report(await renderFrames(id, times, zones));
  if (command === 'video' && id) return video(id);
  throw new Error(USAGE);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
