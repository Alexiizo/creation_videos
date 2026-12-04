// What each kind of job does. Heavy modules (Chromium, Claude) are loaded only by the worker that needs them.

import type { Job, JobParams } from '../../shared/schemas/job';
import { toWorkspacePath as workspacePath } from '../workspace';
import type { JobReporter } from './reporter';

/** The final changes of a job (status, summary, outputs...). */
export type TaskOutcome = Partial<Job> & Pick<Job, 'status'>;

type Params<K extends JobParams['kind']> = Extract<JobParams, { kind: K }>;

function seconds(value: number): string {
  return `${value.toFixed(1).replace('.', ',')} s`;
}

async function stills(params: Params<'stills'>, reporter: JobReporter): Promise<TaskOutcome> {
  const { renderStills } = await import('../../render/tasks');
  reporter.step('info', 'Je dessine une image par phrase');
  const file = await renderStills(params.video);
  return { status: 'done', summary: 'Planche prête : regarde-la en entier.', outputs: [workspacePath(file)] };
}

async function video(params: Params<'video'>, reporter: JobReporter): Promise<TaskOutcome> {
  const { renderVideo } = await import('../../render/video');
  reporter.step('info', 'Je dessine et j’encode chaque image');
  const started = Date.now();
  const result = await renderVideo(params.video, (done, total) =>
    reporter.progress(done / total, `Image ${done} sur ${total}`),
  );
  const took = (Date.now() - started) / 1000;
  return {
    status: 'done',
    progress: 1,
    summary: `MP4 prêt : ${seconds(result.duration)} de vidéo, rendue en ${seconds(took)}.`,
    outputs: [workspacePath(result.file), workspacePath(result.cover)],
  };
}

async function sheets(params: Params<'sheets'>, reporter: JobReporter): Promise<TaskOutcome> {
  const { renderSheets } = await import('../../render/tasks');
  reporter.step('info', 'Je dessine les expressions, les gestes et les effets');
  const files = await renderSheets(params.mascot);
  return { status: 'done', summary: 'Planches prêtes : regarde chaque case.', outputs: files.map(workspacePath) };
}

async function voice(params: Params<'voice'>, reporter: JobReporter): Promise<TaskOutcome> {
  const { loadEnv } = await import('../env');
  const { generateVoice } = await import('../voice/generate');
  loadEnv();
  const result = await generateVoice(params.video, {
    only: params.lines,
    force: params.force,
    onLine: (lineId, index, total) => {
      reporter.progress(index / total, `Voix de la phrase ${lineId} (${index + 1} sur ${total})`);
      reporter.step('tool', `Voix de la phrase ${lineId}`);
    },
  });
  const summary =
    result.generated.length === 0
      ? 'Rien à générer : toutes les phrases ont déjà leur voix.'
      : `${result.generated.length} phrase(s) générée(s), ${result.kept.length} gardée(s).`;
  return { status: 'done', progress: 1, summary };
}

async function claude(job: Job, reporter: JobReporter): Promise<TaskOutcome> {
  const { runClaudeJob } = await import('../claude/run');
  return runClaudeJob(job, reporter);
}

export function runTask(job: Job, reporter: JobReporter): Promise<TaskOutcome> {
  const params = job.params;
  switch (params.kind) {
    case 'stills':
      return stills(params, reporter);
    case 'video':
      return video(params, reporter);
    case 'sheets':
      return sheets(params, reporter);
    case 'voice':
      return voice(params, reporter);
    case 'claude':
      return claude(job, reporter);
  }
}
