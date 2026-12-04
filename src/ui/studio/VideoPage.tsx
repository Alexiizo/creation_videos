// A video in the Studio: the live preview beside the script, the jobs (contact sheet, voice, MP4), the publishing kit.

import { ArrowLeft, ChevronDown, Clapperboard, Plus, RefreshCw, Settings2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SceneSource } from '../../engine/load';
import { lineAt } from '../../engine/timeline/compile';
import type { Timeline } from '../../engine/timeline/types';
import { draftTimings } from '../../shared/draft-voice';
import type { Job } from '../../shared/schemas/job';
import type { Line, Video } from '../../shared/schemas/video';
import { mp4UpToDate } from '../../shared/video-stage';
import { ConflictBanner, SaveBar } from '../components/editing';
import { Badge, Button, EmptyState, Spinner, Tabs } from '../components/ui';
import { errorText } from '../lib/api';
import { seconds } from '../lib/format';
import { useDebounced, useLeaveGuard, useSaveShortcut } from '../lib/hooks';
import { useJobs } from '../lib/jobs';
import { href } from '../lib/router';
import { useSessionPart } from '../lib/session';
import { useToasts } from '../lib/toasts';
import { LineCard } from './LineCard';
import { Preview, type PreviewHandle } from './Preview';
import { PublishPanel } from './PublishPanel';
import { RendersPanel } from './RendersPanel';
import { useVideoEditor } from './useVideoEditor';
import { VideoActions } from './VideoActions';
import { VideoSettings } from './VideoSettings';

type Tab = 'script' | 'publication' | 'rendus';
const PREVIEW_DELAY_MS = 350;
const NEW_LINE = 'Nouvelle phrase.';

function nextLineId(lines: readonly Line[]): string {
  const numbers = lines.map((line) => Number(/^l(\d+)$/.exec(line.id)?.[1] ?? 0));
  return `l${Math.max(0, ...numbers) + 1}`;
}

/** Notifies when a job of this video ends, with a way to see the result. */
function useJobEndings(videoId: string, onDone: (job: Job) => void): void {
  const { jobs } = useJobs();
  const seen = useRef(new Map<string, Job['status']>());
  useEffect(() => {
    for (const job of jobs) {
      if (!('video' in job.params) || job.params.video !== videoId) continue;
      const before = seen.current.get(job.id);
      seen.current.set(job.id, job.status);
      if (before && before !== job.status && (job.status === 'done' || job.status === 'failed')) onDone(job);
    }
  }, [jobs, videoId, onDone]);
}

export function VideoPage({ id }: { id: string }) {
  const editor = useVideoEditor(id);
  const { detail, draft, valid, issues, dirty } = editor;
  const { notify } = useToasts();
  const preview = useRef<PreviewHandle>(null);
  const [timeline, setTimeline] = useState<Timeline>();
  const [now, setNow] = useState(0);
  const [tab, setTab] = useState<Tab>('script');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const settled = useDebounced(valid, PREVIEW_DELAY_MS);
  const source = useMemo<SceneSource | undefined>(() => {
    if (!detail || !settled) return undefined;
    const voice = draftTimings(detail.video, settled, detail.voice.timings);
    return { video: settled, mascot: detail.mascot, voice, assetBase: detail.assetBase };
  }, [detail, settled]);

  const currentIndex = timeline ? lineAt(timeline, now) : -1;
  const currentLine = timeline?.lines[currentIndex];
  useSessionPart('studio-video', { video: id, line: currentLine?.id, time: Math.round(now * 10) / 10 });

  const save = useCallback(async () => {
    try {
      return await editor.save();
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
      return false;
    }
  }, [editor, notify]);
  useSaveShortcut(
    useCallback(() => {
      if (dirty && valid) void save();
    }, [dirty, valid, save]),
  );
  useLeaveGuard(dirty);

  useJobEndings(
    id,
    useCallback(
      (job: Job) => {
        if (job.status === 'failed') notify({ kind: 'error', text: `${job.title} : ${job.error ?? 'échec'}` });
        else
          notify({
            kind: 'ok',
            text: job.summary ?? `${job.title} : terminé`,
            action: { label: 'Voir', run: () => setTab('rendus') },
          });
      },
      [notify],
    ),
  );

  if (editor.loadError && !detail) {
    return (
      <div className="p-6">
        <EmptyState
          icon={Clapperboard}
          title="Cette vidéo ne s’ouvre pas"
          action={
            <Button icon={RefreshCw} onClick={() => void editor.reload()}>
              Réessayer
            </Button>
          }
        >
          <p className="whitespace-pre-line text-left">{editor.loadError}</p>
          <p className="mt-2">Demande à Claude de réparer le fichier (panneau Claude), puis réessaie.</p>
        </EmptyState>
      </div>
    );
  }
  if (!detail || !draft) {
    return (
      <div className="grid h-64 place-items-center">
        <Spinner size={24} />
      </div>
    );
  }

  const setLines = (change: (lines: Line[]) => Line[]) =>
    editor.update((video) => ({ ...video, lines: change(video.lines) }));
  const setVideo = (change: Partial<Video>) => editor.update((video) => ({ ...video, ...change }));
  const lineIssues = (index: number) => issues.filter((issue) => issue.path[0] === 'lines' && issue.path[1] === index);
  const otherIssues = issues.filter((issue) => issue.path[0] !== 'lines');
  const voiced = new Set(Object.keys(source?.voice ?? {}));
  const stale = detail.files.mp4 !== undefined && !mp4UpToDate(detail.files, detail.updatedAt);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 pb-28 md:p-6 md:pb-28">
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={href('studio')}
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft size={16} /> Vidéos
        </a>
        <h2 className="min-w-0 flex-1 truncate text-2xl font-black">{draft.title}</h2>
        <VideoActions detail={detail} dirty={dirty} canSave={Boolean(valid)} save={save} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Badge>{draft.lines.length} phrases</Badge>
        {timeline && <Badge>{seconds(timeline.duration)}</Badge>}
        <Badge tone={detail.voice.missing.length === 0 ? 'ok' : 'warn'}>
          {detail.voice.missing.length === 0 ? 'voix complète' : `voix : ${detail.voice.missing.length} à faire`}
        </Badge>
        <span>
          Mascotte :{' '}
          <a className="font-semibold text-brand-600 hover:underline" href={href('mascottes', detail.mascot.id)}>
            {detail.mascot.name}
          </a>
        </span>
      </div>

      <ConflictBanner
        subject="La vidéo"
        editor={editor}
        onError={(e) => notify({ kind: 'error', text: errorText(e) })}
      />

      <div className="grid gap-6 @3xl:grid-cols-[minmax(240px,320px)_1fr] @6xl:grid-cols-[minmax(280px,380px)_1fr]">
        <div className="mx-auto w-full max-w-[300px] @3xl:sticky @3xl:top-4 @3xl:mx-0 @3xl:max-w-none @3xl:self-start">
          {source ? (
            <Preview source={source} handle={preview} onTime={setNow} onTimeline={setTimeline} />
          ) : (
            <div className="grid aspect-[9/16] place-items-center rounded-[22px] bg-ink/5 text-sm text-muted">
              Corrige le script pour voir l’aperçu
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Tabs<Tab>
            items={[
              { id: 'script', label: 'Script' },
              { id: 'publication', label: 'Publication' },
              { id: 'rendus', label: 'Rendus', badge: stale ? <Badge tone="warn">à refaire</Badge> : undefined },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'script' && (
            <>
              <div className="card">
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-4 py-3 text-left font-bold"
                  aria-expanded={settingsOpen}
                  onClick={() => setSettingsOpen(!settingsOpen)}
                >
                  <Settings2 size={16} className="shrink-0" />
                  <span className="shrink-0 whitespace-nowrap">Réglages de la vidéo</span>
                  <span className="truncate text-sm font-normal text-muted">
                    {draft.hook ? `— accroche : « ${draft.hook.text} »` : '— pas d’accroche écrite'}
                  </span>
                  <ChevronDown
                    size={16}
                    className={`ml-auto shrink-0 transition-transform ${settingsOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {settingsOpen && (
                  <div className="border-t border-line p-4">
                    <VideoSettings video={draft} onChange={setVideo} />
                  </div>
                )}
              </div>
              {otherIssues.length > 0 && (
                <ul className="list-disc rounded-lg bg-danger-soft py-2 pr-3 pl-8 text-xs text-danger" role="alert">
                  {otherIssues.map((issue) => (
                    <li key={`${issue.path.join('.')}:${issue.message}`}>
                      {issue.path.join('.')} : {issue.message}
                    </li>
                  ))}
                </ul>
              )}
              {draft.lines.map((line, index) => (
                <LineCard
                  key={line.id}
                  line={line}
                  index={index}
                  count={draft.lines.length}
                  timed={timeline?.lines[index]?.id === line.id ? timeline.lines[index] : undefined}
                  current={index === currentIndex}
                  voiced={voiced.has(line.id)}
                  issues={lineIssues(index)}
                  onChange={(next) => setLines((lines) => lines.map((l, i) => (i === index ? next : l)))}
                  onMove={(delta) =>
                    setLines((lines) => {
                      const moved = [...lines];
                      const [item] = moved.splice(index, 1);
                      if (item) moved.splice(index + delta, 0, item);
                      return moved;
                    })
                  }
                  onDuplicate={() =>
                    setLines((lines) => {
                      const copy = { ...line, id: nextLineId(lines) };
                      return [...lines.slice(0, index + 1), copy, ...lines.slice(index + 1)];
                    })
                  }
                  onRemove={() => setLines((lines) => lines.filter((_, i) => i !== index))}
                  onPlay={() => {
                    const start = timeline?.lines[index]?.start;
                    if (start !== undefined) preview.current?.seek(start, true);
                  }}
                />
              ))}
              <Button
                icon={Plus}
                onClick={() => setLines((lines) => [...lines, { id: nextLineId(lines), text: NEW_LINE }])}
              >
                Ajouter une phrase
              </Button>
            </>
          )}
          {tab === 'publication' && (
            <PublishPanel video={draft} now={now} onChange={(publish) => setVideo({ publish })} />
          )}
          {tab === 'rendus' && <RendersPanel files={detail.files} videoId={id} stale={stale} />}
        </div>
      </div>

      <SaveBar editor={editor} onSave={() => void save()} />
    </div>
  );
}
