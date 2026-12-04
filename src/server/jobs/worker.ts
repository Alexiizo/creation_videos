// Runs ONE job, detached from the Atelier: `node --import tsx src/server/jobs/worker.ts <jobId>` (started by the
// runner). Everything it does goes to the job file; its own output goes to <jobId>.log.

import { nowIso } from '../../shared/schemas/common';
import { errorMessage } from '../errors';
import { JobReporter } from './reporter';
import { readJob } from './store';
import { runTask } from './tasks';

/** After a stop request, time left to Chromium / Claude to close before the worker exits anyway. */
const STOP_GRACE_MS = 4000;

async function main(jobId: string | undefined): Promise<void> {
  if (!jobId) throw new Error('Usage: worker.ts <jobId>');
  const job = await readJob(jobId);
  const reporter = new JobReporter({
    ...job,
    status: 'running',
    startedAt: job.startedAt ?? nowIso(),
    error: undefined,
  });
  process.once('SIGTERM', () => {
    // The Atelier asked to stop: it writes the final state itself once every process of the job is gone.
    reporter.freeze();
    setTimeout(() => process.exit(143), STOP_GRACE_MS).unref();
  });
  await reporter.flush();
  try {
    await reporter.finish(await runTask(reporter.current, reporter));
  } catch (error) {
    console.error(error);
    await reporter.finish({ status: 'failed', error: errorMessage(error) });
    process.exitCode = 1;
  }
}

main(process.argv[2]).catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
