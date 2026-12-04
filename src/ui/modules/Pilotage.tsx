// "Pilotage": where everything stands and the next action — what blocks first, then each video's next step — the jobs
// to follow, and where the Atelier itself is (the roadmap's "Reprise" block).

import { ArrowRight, CircleAlert, Compass, PartyPopper } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { KnowledgeDoc, MascotSummary, VideoSummary } from '../../shared/api';
import { type NextAction, nextActions } from '../../shared/next-actions';
import type { Job } from '../../shared/schemas/job';
import { ACTIVE_STATUSES } from '../../shared/schemas/job';
import { JobCard } from '../components/JobCard';
import { Markdown } from '../components/Markdown';
import { Badge, EmptyState, SectionTitle, Spinner } from '../components/ui';
import { api, errorText } from '../lib/api';
import { useAtelierEvent } from '../lib/events';
import { useHealth } from '../lib/health';
import { useJobs } from '../lib/jobs';
import { href } from '../lib/router';

const MORE_ACTIONS = 6;
const RECENT_FAILURES = 3;
const FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000;
const ROADMAP = 'docs/FEUILLE-DE-ROUTE.md';
const RESUME = /<!-- reprise:debut -->([\s\S]*?)<!-- reprise:fin -->/;

function usePipeline() {
  const [videos, setVideos] = useState<VideoSummary[]>();
  const [mascots, setMascots] = useState<MascotSummary[]>();
  const [error, setError] = useState<string>();
  const load = useCallback(() => {
    Promise.all([api.get<VideoSummary[]>('/api/videos'), api.get<MascotSummary[]>('/api/mascots')])
      .then(([loadedVideos, loadedMascots]) => {
        setVideos(loadedVideos);
        setMascots(loadedMascots);
        setError(undefined);
      })
      .catch((reason: unknown) => setError(errorText(reason)));
  }, []);
  useEffect(load, [load]);
  useAtelierEvent((event) => {
    if (event.type === 'change' && event.what !== 'knowledge' && event.what !== 'sheet') load();
  });
  return { videos, mascots, error };
}

function useResumeBlock(): string | undefined {
  const [text, setText] = useState<string>();
  const load = useCallback(() => {
    api
      .get<KnowledgeDoc>(`/api/knowledge/doc?path=${encodeURIComponent(ROADMAP)}`)
      .then((doc) => setText(RESUME.exec(doc.text)?.[1]?.trim()))
      .catch(() => setText(undefined));
  }, []);
  useEffect(load, [load]);
  useAtelierEvent((event) => {
    if (event.type === 'change' && event.what === 'knowledge') load();
  });
  return text;
}

function NextActionCard({ action }: { action: NextAction }) {
  const blocker = action.weight === 'blocker';
  return (
    <a
      href={href(action.target.module, action.target.id)}
      className={`card group flex items-center gap-4 p-5 transition-shadow hover:shadow-[var(--shadow-pop)] ${blocker ? 'border-danger/40' : 'border-brand-200'}`}
    >
      <div className={`rounded-xl p-3 ${blocker ? 'bg-danger-soft text-danger' : 'bg-brand-50 text-brand-600'}`}>
        {blocker ? <CircleAlert size={24} /> : <Compass size={24} />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold tracking-wide text-muted uppercase">La prochaine action</p>
        <p className="text-xl font-black group-hover:text-brand-600">{action.title}</p>
        <p className="text-sm text-ink-soft">{action.detail}</p>
      </div>
      <ArrowRight className="shrink-0 text-muted transition-transform group-hover:translate-x-1" />
    </a>
  );
}

function ActionRow({ action }: { action: NextAction }) {
  return (
    <li>
      <a
        href={href(action.target.module, action.target.id)}
        className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-ink/5"
      >
        <Badge tone={action.weight === 'blocker' ? 'danger' : 'neutral'}>
          {action.weight === 'blocker' ? 'bloquant' : 'à faire'}
        </Badge>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{action.title}</span>
          <span className="block truncate text-xs text-muted">{action.detail}</span>
        </span>
        <ArrowRight size={16} className="shrink-0 text-muted" />
      </a>
    </li>
  );
}

function jobsToFollow(jobs: readonly Job[], now: number): Job[] {
  const following = jobs.filter((job) => ACTIVE_STATUSES.has(job.status) || job.status === 'paused');
  const failures = jobs
    .filter((job) => job.status === 'failed' && now - Date.parse(job.updatedAt) < FAILURE_WINDOW_MS)
    .slice(0, RECENT_FAILURES);
  return [...following, ...failures];
}

export function Pilotage() {
  const { health } = useHealth();
  const { jobs } = useJobs();
  const { videos, mascots, error } = usePipeline();
  const resume = useResumeBlock();
  const actions = useMemo(
    () => (health && videos && mascots ? nextActions({ checks: health.checks, mascots, videos, jobs }) : undefined),
    [health, videos, mascots, jobs],
  );
  const following = jobsToFollow(jobs, Date.now());
  const [first, ...rest] = actions ?? [];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 md:p-6">
      {error && <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {!actions && !error && <Spinner />}
      {actions && !first && (
        <EmptyState icon={PartyPopper} title="Rien ne t’attend">
          Tout est à jour : chaque vidéo est publiée ou en cours de travail.
        </EmptyState>
      )}
      {first && <NextActionCard action={first} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {rest.length > 0 && (
          <section className="card p-4">
            <SectionTitle>Ensuite</SectionTitle>
            <ul className="flex flex-col">
              {rest.slice(0, MORE_ACTIONS).map((action) => (
                <ActionRow key={action.id} action={action} />
              ))}
            </ul>
            {rest.length > MORE_ACTIONS && (
              <p className="px-3 pt-2 text-xs text-muted">et {rest.length - MORE_ACTIONS} autres</p>
            )}
          </section>
        )}
        <section className="card p-4">
          <SectionTitle>Travaux à suivre</SectionTitle>
          {following.length === 0 ? (
            <p className="text-sm text-muted">Rien en cours. Les rendus, voix et demandes à Claude apparaissent ici.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {following.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          )}
        </section>
      </div>

      {resume && (
        <details className="card p-4">
          <summary className="cursor-pointer font-extrabold">Où en est l’Atelier lui-même (feuille de route)</summary>
          <Markdown className="mt-4 text-sm">{resume}</Markdown>
        </details>
      )}
    </div>
  );
}
