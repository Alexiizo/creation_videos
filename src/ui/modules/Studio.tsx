// The Studio: every video and where it stands; create one (alone, or written by Claude).

import { Clapperboard, Film, type LucideIcon, Mic, Plus, Sparkles, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import type { MascotSummary, SavedVideo, VideoSummary } from '../../shared/api';
import type { Job } from '../../shared/schemas/job';
import { type VideoStage, videoStage } from '../../shared/video-stage';
import { Badge, Button, Dialog, EmptyState, Spinner, type Tone } from '../components/ui';
import { api, errorText } from '../lib/api';
import { useAtelierEvent } from '../lib/events';
import { ago, plural } from '../lib/format';
import { useJobs } from '../lib/jobs';
import { href, navigate } from '../lib/router';
import { useToasts } from '../lib/toasts';
import { VideoPage } from '../studio/VideoPage';

const WRITE_PROMPT = (idea: string) =>
  `Écris toute cette vidéo, de l'accroche à l'appel à l'action, à partir de l'idée : « ${idea} ». Suis le playbook viral (knowledge/viral.md s'il existe), la personnalité de la mascotte, et les règles de CLAUDE.md. Puis lance la planche et regarde-la.`;

const STAGE_BADGE: Record<VideoStage, { label: (video: VideoSummary) => string; tone: Tone; icon?: LucideIcon }> = {
  broken: { label: () => 'fichier à réparer', tone: 'danger', icon: TriangleAlert },
  voice: { label: (video) => `voix : ${video.voiceMissing} à faire`, tone: 'warn', icon: Mic },
  render: { label: () => 'rendu à faire', tone: 'warn' },
  ready: { label: () => 'prête à publier', tone: 'ok' },
  published: { label: () => 'publiée', tone: 'ok' },
};

function NewVideoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const mascotId = useId();
  const ideaId = useId();
  const { notify } = useToasts();
  const { remember } = useJobs();
  const [mascots, setMascots] = useState<MascotSummary[]>([]);
  const [title, setTitle] = useState('');
  const [mascot, setMascot] = useState('');
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    api
      .get<MascotSummary[]>('/api/mascots')
      .then((list) => {
        const usable = list.filter((m) => m.mascot);
        setMascots(usable);
        setMascot((current) => current || usable[0]?.id || '');
      })
      .catch((error: unknown) => notify({ kind: 'error', text: errorText(error) }));
  }, [open, notify]);

  const create = async (withClaude: boolean) => {
    setBusy(true);
    try {
      const saved = await api.post<SavedVideo>('/api/videos', { title, mascot, idea: idea || undefined });
      if (withClaude) {
        const scope = { kind: 'video', video: saved.video.id };
        remember(await api.post<Job>('/api/claude/ask', { scope, prompt: WRITE_PROMPT(idea || title) }));
      }
      onClose();
      navigate('studio', saved.video.id);
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title="Nouvelle vidéo"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button busy={busy} disabled={!title.trim() || !mascot} onClick={() => void create(false)}>
            Créer vide
          </Button>
          <Button
            variant="primary"
            icon={Sparkles}
            busy={busy}
            disabled={!title.trim() || !mascot}
            onClick={() => void create(true)}
          >
            Créer et faire écrire par Claude
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor={titleId} className="label">
            Titre (pour toi)
          </label>
          <input
            id={titleId}
            className="field"
            value={title}
            maxLength={120}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ex. Le « vu » qui tue"
          />
        </div>
        <div>
          <label htmlFor={mascotId} className="label">
            Mascotte
          </label>
          <select id={mascotId} className="field" value={mascot} onChange={(e) => setMascot(e.target.value)}>
            {mascots.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={ideaId} className="label">
            L’idée, en une phrase (Claude part de là)
          </label>
          <textarea
            id={ideaId}
            className="field min-h-20"
            maxLength={300}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="ex. Prendre position : laisser en « vu » est pire que ne pas répondre."
          />
        </div>
      </div>
    </Dialog>
  );
}

function VideoList() {
  const [videos, setVideos] = useState<VideoSummary[]>();
  const [error, setError] = useState<string>();
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => {
    api
      .get<VideoSummary[]>('/api/videos')
      .then((list) => {
        setVideos(list);
        setError(undefined);
      })
      .catch((reason: unknown) => setError(errorText(reason)));
  }, []);
  useEffect(load, [load]);
  useAtelierEvent((event) => {
    if (event.type === 'change' && (event.what === 'video' || event.what === 'render' || event.what === 'voice'))
      load();
  });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Une mascotte face caméra, une situation que tout le monde vit, une prise de position — puis l’app.
        </p>
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          Nouvelle vidéo
        </Button>
      </div>
      {error && <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {!videos && !error && <Spinner />}
      {videos?.length === 0 && (
        <EmptyState
          icon={Clapperboard}
          title="Aucune vidéo"
          action={
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
              Créer la première
            </Button>
          }
        >
          Donne une idée en une phrase : Claude écrit le script, tu retouches, l’Atelier fait le reste.
        </EmptyState>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {videos?.map((video) => {
          const badge = STAGE_BADGE[videoStage(video)];
          return (
            <a
              key={video.id}
              href={href('studio', video.id)}
              className="card group flex gap-4 p-3 transition-shadow hover:shadow-[var(--shadow-pop)]"
            >
              <div className="grid aspect-[9/16] w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-ink/5">
                {video.files.cover ? (
                  <img src={video.files.cover.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Film className="text-muted" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2 py-1">
                <h3 className="line-clamp-2 font-extrabold group-hover:text-brand-600">{video.title}</h3>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={badge.tone} icon={badge.icon}>
                    {badge.label(video)}
                  </Badge>
                </div>
                <p className="mt-auto text-xs text-muted">
                  {video.error ? 'invalide' : plural(video.lines, 'phrase', 'phrases')} · {ago(video.updatedAt)}
                </p>
              </div>
            </a>
          );
        })}
      </div>
      <NewVideoDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

export function Studio({ id }: { id?: string }) {
  return id ? <VideoPage key={id} id={id} /> : <VideoList />;
}
