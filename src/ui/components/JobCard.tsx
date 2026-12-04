// One background job: what it is, where it is, what to do with it (stop, resume, retry, open the result).

import {
  CircleAlert,
  CircleCheck,
  CirclePause,
  CircleX,
  Clock,
  ExternalLink,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useState } from 'react';
import type { Job } from '../../shared/schemas/job';
import { errorText } from '../lib/api';
import { ago } from '../lib/format';
import { useJobs } from '../lib/jobs';
import { useToasts } from '../lib/toasts';
import { Badge, Button, Progress, type Tone } from './ui';

export const STATUS: Record<Job['status'], { label: string; tone: Tone; icon: typeof Clock }> = {
  queued: { label: 'En attente', tone: 'neutral', icon: Clock },
  running: { label: 'En cours', tone: 'brand', icon: Play },
  paused: { label: 'En pause', tone: 'warn', icon: CirclePause },
  done: { label: 'Terminé', tone: 'ok', icon: CircleCheck },
  failed: { label: 'Échec', tone: 'danger', icon: CircleAlert },
  canceled: { label: 'Annulé', tone: 'neutral', icon: CircleX },
};

export function outputUrl(path: string): string {
  return `/workspace/${path}`;
}

export function JobActions({ job, compact = false }: { job: Job; compact?: boolean }) {
  const { stop, resume, retry } = useJobs();
  const { notify } = useToasts();
  const [busy, setBusy] = useState(false);
  const run = (action: (id: string) => Promise<Job>) => async () => {
    setBusy(true);
    try {
      await action(job.id);
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };
  const size = compact ? 'sm' : 'md';
  return (
    <div className="flex flex-wrap gap-2">
      {(job.status === 'running' || job.status === 'queued') && (
        <Button size={size} icon={Square} busy={busy} onClick={run(stop)}>
          {job.params.kind === 'claude' && job.status === 'running' ? 'Arrêter' : 'Annuler'}
        </Button>
      )}
      {job.status === 'paused' && (
        <>
          <Button size={size} variant="primary" icon={Play} busy={busy} onClick={run(resume)}>
            Reprendre
          </Button>
          <Button size={size} icon={CircleX} busy={busy} onClick={run(stop)}>
            Abandonner
          </Button>
        </>
      )}
      {(job.status === 'failed' || job.status === 'canceled') && job.params.kind !== 'claude' && (
        <Button size={size} icon={RotateCcw} busy={busy} onClick={run(retry)}>
          Relancer
        </Button>
      )}
    </div>
  );
}

export function JobCard({ job }: { job: Job }) {
  const status = STATUS[job.status];
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold leading-snug">{job.title}</p>
        <Badge tone={status.tone} icon={status.icon}>
          {status.label}
        </Badge>
      </div>
      {job.status === 'running' && <Progress value={job.progress} label={job.title} />}
      {job.step && job.status === 'running' && <p className="truncate text-xs text-muted">{job.step}</p>}
      {job.error && <p className="whitespace-pre-line text-xs text-danger">{job.error}</p>}
      {job.summary && job.status === 'done' && job.params.kind !== 'claude' && (
        <p className="text-xs text-ink-soft">{job.summary}</p>
      )}
      {job.outputs.length > 0 && job.status === 'done' && (
        <div className="flex flex-wrap gap-2">
          {job.outputs.map((path) => (
            <a
              key={path}
              href={outputUrl(path)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
            >
              <ExternalLink size={12} />
              {path.split('/').pop()}
            </a>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">{ago(job.updatedAt)}</span>
        <JobActions job={job} compact />
      </div>
    </div>
  );
}
