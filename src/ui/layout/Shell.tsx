// The frame of every screen: the menu of modules, the header (connection, jobs, Claude), the page, the Claude panel.

import { Activity, Bot, WifiOff } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ACTIVE_STATUSES } from '../../shared/schemas/job';
import { JobCard } from '../components/JobCard';
import { Badge, IconButton } from '../components/ui';
import { useConnected } from '../lib/events';
import { useJobs } from '../lib/jobs';
import { href, type Route } from '../lib/router';
import { MENU, MODULE_INFO } from '../modules';

const RECENT_JOBS = 8;

function Menu({ route }: { route: Route }) {
  return (
    <nav aria-label="Modules" className="flex gap-1 overflow-x-auto p-2 md:flex-col md:overflow-visible md:p-3">
      {MENU.map((module) => {
        const info = MODULE_INFO[module];
        const active = route.module === module;
        const Icon = info.icon;
        return (
          <a
            key={module}
            href={href(module)}
            aria-current={active ? 'page' : undefined}
            title={info.description}
            className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              active ? 'bg-brand-500 text-white shadow-sm' : 'text-ink-soft hover:bg-ink/5'
            }`}
          >
            <Icon size={17} />
            <span>{info.label}</span>
            {info.phase && !active && (
              <span className="ml-auto hidden text-[11px] font-medium text-muted md:inline">{info.phase}</span>
            )}
          </a>
        );
      })}
    </nav>
  );
}

function JobsMenu() {
  const { jobs } = useJobs();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const active = jobs.filter((job) => ACTIVE_STATUSES.has(job.status) || job.status === 'paused');
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-ink-soft hover:bg-ink/5"
      >
        <Activity
          size={17}
          className={active.some((j) => j.status === 'running') ? 'animate-pulse text-brand-500' : ''}
        />
        <span className="hidden sm:inline">Travaux</span>
        {active.length > 0 && <Badge tone="brand">{active.length}</Badge>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 flex max-h-[70vh] w-[min(380px,calc(100vw-2rem))] flex-col gap-2 overflow-y-auto rounded-2xl border border-line bg-paper p-3 shadow-[var(--shadow-pop)]">
          {jobs.length === 0 && <p className="p-3 text-sm text-muted">Aucun travail pour l’instant.</p>}
          {jobs.slice(0, RECENT_JOBS).map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Shell({
  route,
  panel,
  panelOpen,
  onTogglePanel,
  children,
}: {
  route: Route;
  panel: ReactNode;
  panelOpen: boolean;
  onTogglePanel: () => void;
  children: ReactNode;
}) {
  const connected = useConnected();
  const info = MODULE_INFO[route.module];
  useEffect(() => {
    document.title = `${info.label} · L’Atelier`;
  }, [info.label]);
  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="shrink-0 border-b border-line bg-card md:w-56 md:border-r md:border-b-0">
        <a href={href('pilotage')} className="hidden items-center gap-2 px-5 pt-5 pb-2 md:flex">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 font-display text-lg font-black text-white">
            A
          </span>
          <span className="font-display text-lg font-black">L’Atelier</span>
        </a>
        <Menu route={route} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-card/80 px-4 backdrop-blur">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-black">{info.label}</h1>
          </div>
          <div className="flex items-center gap-1">
            {!connected && (
              <span
                className="inline-flex items-center gap-1.5 rounded-lg bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn"
                role="status"
              >
                <WifiOff size={14} /> Reconnexion…
              </span>
            )}
            <JobsMenu />
            <IconButton
              icon={Bot}
              label={panelOpen ? 'Fermer le panneau Claude (Ctrl+K)' : 'Ouvrir le panneau Claude (Ctrl+K)'}
              onClick={onTogglePanel}
              className={panelOpen ? 'bg-brand-50 text-brand-600' : ''}
            />
          </div>
        </header>
        <div className="flex min-h-0 flex-1">
          <main key={`${route.module}/${route.id ?? ''}`} className="@container min-w-0 flex-1 overflow-y-auto">
            {children}
          </main>
          {panelOpen && panel}
        </div>
      </div>
    </div>
  );
}
