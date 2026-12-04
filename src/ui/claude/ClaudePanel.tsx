// The Claude panel: Alexis asks, shows, corrects; Claude works in the scope of what is open (one video, or the whole
// Atelier), each action shown live. A conversation per scope; requests can be stopped, resumed, undone.

import {
  Bot,
  Clapperboard,
  Globe,
  Info,
  MessageSquare,
  MessagesSquare,
  RotateCcw,
  Send,
  ShieldAlert,
  TriangleAlert,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ClaudeStatus } from '../../shared/api';
import type { ClaudeScope, Job, JobStep } from '../../shared/schemas/job';
import { JobActions, STATUS } from '../components/JobCard';
import { Markdown } from '../components/Markdown';
import { Badge, Button, IconButton, Spinner } from '../components/ui';
import { api, errorText } from '../lib/api';
import { useClaudePanel } from '../lib/claude-panel';
import { useAtelierEvent } from '../lib/events';
import { seconds } from '../lib/format';
import { useJobs } from '../lib/jobs';
import type { Route } from '../lib/router';
import { useSessionPart } from '../lib/session';
import { useToasts } from '../lib/toasts';

const PROMPT_MAX = 4000;
const STEPS_SHOWN = 6;

const STEP_ICON: Record<JobStep['kind'], typeof Info> = {
  info: Info,
  tool: Wrench,
  text: MessageSquare,
  denied: ShieldAlert,
  error: TriangleAlert,
  resume: RotateCcw,
};

function scopeParam(scope: ClaudeScope): string {
  return scope.kind === 'video' ? `video:${scope.video}` : 'atelier';
}

function sameScope(job: Job, scope: ClaudeScope): boolean {
  return job.params.kind === 'claude' && scopeParam(job.params.scope) === scopeParam(scope);
}

/** Stable keys from the steps' content (steps are only ever appended; identical ones get a counter). */
function keyed(steps: readonly JobStep[]): { step: JobStep; key: string }[] {
  const seen = new Map<string, number>();
  return steps.map((step) => {
    const base = `${step.at}|${step.kind}|${step.text}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { step, key: `${base}#${count}` };
  });
}

function Steps({ job }: { job: Job }) {
  const [all, setAll] = useState(false);
  // Claude's last words are its answer, shown below: not twice.
  const steps = job.steps.filter((step, i, list) => !(i === list.length - 1 && step.kind === 'text' && job.summary));
  const shown = all ? steps : steps.slice(-STEPS_SHOWN);
  if (steps.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-paper p-2">
      {steps.length > STEPS_SHOWN && (
        <button
          type="button"
          className="self-start text-xs font-semibold text-brand-600 hover:underline"
          onClick={() => setAll(!all)}
        >
          {all ? 'Moins de détails' : `Voir les ${steps.length} étapes`}
        </button>
      )}
      <ol className="flex flex-col gap-1">
        {keyed(shown).map(({ step, key }) => {
          const Icon = STEP_ICON[step.kind];
          const tone =
            step.kind === 'denied' || step.kind === 'error'
              ? 'text-danger'
              : step.kind === 'text'
                ? 'text-ink'
                : 'text-muted';
          return (
            <li key={key} className={`flex gap-2 text-xs ${tone}`}>
              <Icon size={13} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-words">{step.text}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Exchange({ job, onUndo }: { job: Job; onUndo: (job: Job) => void }) {
  const status = STATUS[job.status];
  const prompt = job.params.kind === 'claude' ? job.params.prompt : '';
  const undoable = job.status === 'done' && Boolean(job.claude?.backup);
  return (
    <div className="flex flex-col gap-2">
      <div className="ml-8 self-end rounded-2xl rounded-br-sm bg-brand-500 px-3 py-2 text-sm whitespace-pre-line text-white">
        {prompt}
      </div>
      <div className="flex items-center gap-2 text-xs text-muted">
        <Bot size={14} />
        <Badge tone={status.tone}>{status.label}</Badge>
        {job.status === 'running' && <Spinner size={12} label="Claude travaille" />}
        {job.status === 'running' && job.step && <span className="truncate">{job.step}</span>}
        {job.claude?.turns !== undefined && job.status === 'done' && <span>{job.claude.turns} tours</span>}
      </div>
      <Steps job={job} />
      {job.summary && job.status === 'done' && (
        <div className="mr-4 rounded-2xl rounded-bl-sm border border-line bg-card px-3 py-2">
          <Markdown className="text-sm">{job.summary}</Markdown>
        </div>
      )}
      {job.error && job.status !== 'done' && <p className="text-xs whitespace-pre-line text-danger">{job.error}</p>}
      <div className="flex flex-wrap gap-2">
        <JobActions job={job} compact />
        {undoable && (
          <Button size="sm" icon={Undo2} onClick={() => onUndo(job)}>
            Annuler cette demande
          </Button>
        )}
      </div>
    </div>
  );
}

export function ClaudePanel({ route }: { route: Route }) {
  const inputId = useId();
  const { close, proposal } = useClaudePanel();
  const input = useRef<HTMLTextAreaElement>(null);
  const { jobs, remember } = useJobs();
  const { notify } = useToasts();
  const videoScope: ClaudeScope | undefined =
    route.module === 'studio' && route.id ? { kind: 'video', video: route.id } : undefined;
  const [wide, setWide] = useState(false);
  const scope: ClaudeScope = videoScope && !wide ? videoScope : { kind: 'atelier' };
  const key = scopeParam(scope);
  const [status, setStatus] = useState<ClaudeStatus>();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  useSessionPart('claude-draft', draft.trim() ? { draft: draft.trim() } : undefined);

  useEffect(() => {
    if (!proposal) return;
    setDraft(proposal.prompt);
    input.current?.focus();
  }, [proposal]);

  const load = useCallback(() => {
    api
      .get<ClaudeStatus>(`/api/claude/status?scope=${encodeURIComponent(key)}`)
      .then(setStatus)
      .catch((error: unknown) => notify({ kind: 'error', text: errorText(error) }));
  }, [key, notify]);
  useEffect(load, [load]);
  useAtelierEvent((event) => {
    if (event.type === 'job' && event.job.params.kind === 'claude' && event.job.status !== 'running') load();
  });

  const history = useMemo(() => {
    const byId = new Map<string, Job>();
    for (const job of status?.jobs ?? []) byId.set(job.id, job);
    for (const job of jobs) if (sameScope(job, scope)) byId.set(job.id, job);
    return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  }, [status, jobs, scope]);
  const pending = history.find((job) => job.status === 'queued' || job.status === 'running' || job.status === 'paused');

  // Follow the conversation: a new request, a new step, an answer.
  const lastChange = history.at(-1)?.updatedAt;
  useEffect(() => {
    if (lastChange) bottom.current?.scrollIntoView({ block: 'end' });
  }, [lastChange]);

  const send = async () => {
    const prompt = draft.trim();
    if (!prompt) return;
    setSending(true);
    try {
      remember(await api.post<Job>('/api/claude/ask', { scope, prompt }));
      setDraft('');
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    } finally {
      setSending(false);
    }
  };

  const fresh = async () => {
    try {
      setStatus(await api.post<ClaudeStatus>('/api/claude/new', { scope }));
      notify({ kind: 'info', text: 'Nouvelle conversation : Claude repart de zéro à la prochaine demande.' });
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    }
  };

  const undo = async (job: Job) => {
    if (!window.confirm('Remettre la vidéo comme avant cette demande ? Les changements faits depuis seront perdus.'))
      return;
    try {
      await api.post(`/api/jobs/${job.id}/undo`);
      notify({ kind: 'ok', text: 'La vidéo est revenue comme avant cette demande.' });
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    }
  };

  return (
    <aside
      aria-label="Claude"
      className="fixed inset-0 z-40 flex flex-col bg-card md:static md:z-auto md:w-[400px] md:shrink-0 md:border-l md:border-line"
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Bot size={18} className="text-brand-600" />
        <div className="min-w-0 flex-1">
          <p className="font-display font-black">Claude</p>
          <p className="truncate text-xs text-muted">
            Sur {scope.kind === 'video' ? `la vidéo « ${scope.video} »` : 'tout l’Atelier'}
            {status?.continues ? ' · conversation en cours' : ''}
          </p>
        </div>
        {videoScope && (
          <Button
            size="sm"
            variant="ghost"
            icon={wide ? Clapperboard : Globe}
            title={wide ? 'Revenir à cette vidéo' : 'Parler de tout l’Atelier, pas seulement de cette vidéo'}
            onClick={() => setWide(!wide)}
          >
            {wide ? 'Cette vidéo' : 'Tout l’Atelier'}
          </Button>
        )}
        <IconButton
          icon={MessagesSquare}
          size="sm"
          label="Nouvelle conversation"
          disabled={Boolean(pending)}
          onClick={() => void fresh()}
        />
        <IconButton icon={X} size="sm" label="Fermer le panneau (Ctrl+K)" onClick={close} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {status && !status.available && (
          <p className="rounded-lg bg-warn-soft p-3 text-sm text-warn">
            Claude Code est introuvable sur cette machine : voir Réglages.
          </p>
        )}
        {history.length === 0 && (
          <div className="flex flex-col gap-2 text-sm text-muted">
            <p>Demande ce que tu veux, en mots simples. Claude voit ce que tu regardes (la phrase, l’instant).</p>
            <ul className="list-disc space-y-1 pl-5">
              {scope.kind === 'video' ? (
                <>
                  <li>« Rends l’accroche plus choquante, et vérifie la planche. »</li>
                  <li>« Fais les notes que j’ai laissées sur les phrases. »</li>
                  <li>« Propose 3 autres accroches pour cette vidéo. »</li>
                </>
              ) : (
                <>
                  <li>« Écris une vidéo sur … pour la mascotte Nova. »</li>
                  <li>« Qu’est-ce que je dois faire maintenant ? »</li>
                  <li>« Ajoute cette leçon : … »</li>
                </>
              )}
            </ul>
          </div>
        )}
        {history.map((job) => (
          <Exchange key={job.id} job={job} onUndo={(j) => void undo(j)} />
        ))}
        <div ref={bottom} />
      </div>
      <form
        className="flex flex-col gap-2 border-t border-line p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Ta demande à Claude
        </label>
        <textarea
          ref={input}
          id={inputId}
          className="field min-h-20 resize-y"
          placeholder={
            pending ? 'Claude travaille… ta prochaine demande partira après.' : 'Ta demande (Ctrl+Entrée pour envoyer)'
          }
          maxLength={PROMPT_MAX}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted">
            {pending?.status === 'running' && pending.startedAt
              ? `au travail depuis ${seconds((Date.now() - Date.parse(pending.startedAt)) / 1000, 0)}`
              : ''}
          </span>
          <Button
            type="submit"
            variant="primary"
            icon={Send}
            busy={sending}
            disabled={!draft.trim() || Boolean(pending) || status?.available === false}
          >
            Envoyer
          </Button>
        </div>
      </form>
    </aside>
  );
}
