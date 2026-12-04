// The mascots: each one drawn live by the engine; a new one is created by Claude (look, personality, voice).

import { Mic, Plus, Smile, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { FACE_CROP } from '../../engine/character/still';
import type { MascotSummary } from '../../shared/api';
import { Badge, Button, EmptyState, Spinner } from '../components/ui';
import { api, errorText } from '../lib/api';
import { useClaudePanel } from '../lib/claude-panel';
import { useAtelierEvent } from '../lib/events';
import { href } from '../lib/router';
import { MascotCanvas } from '../mascots/MascotCanvas';
import { MascotPage } from '../mascots/MascotPage';

const PORTRAIT = { emotion: 'happy', gesture: 'none' } as const;
const PORTRAIT_SIZE = 360;
const EXCERPT_MAX = 140;

const CREATE_PROMPT =
  'Crée une nouvelle mascotte dans workspace/mascots/ (fichier <id>.json valide pour le schéma Mascot) : propose un personnage dessiné reconnaissable, avec une vraie personnalité qui fait réagir, ses expressions à elle, un look distinct de Nova. Décris-moi d’abord ton idée en 3 lignes, puis crée-la, fais ses planches (npm run render -- sheet <id>) et regarde-les. Mon idée de départ : ';

function excerpt(text: string): string {
  return text.length > EXCERPT_MAX ? `${text.slice(0, EXCERPT_MAX).trimEnd()}…` : text;
}

function MascotCard({ summary }: { summary: MascotSummary }) {
  const { mascot } = summary;
  return (
    <a
      href={href('mascottes', summary.id)}
      className="card group flex flex-col overflow-hidden transition-shadow hover:shadow-[var(--shadow-pop)]"
    >
      <div className="bg-paper">
        {mascot ? (
          <MascotCanvas
            mascot={mascot}
            cell={PORTRAIT}
            crop={FACE_CROP}
            width={PORTRAIT_SIZE}
            height={PORTRAIT_SIZE}
            label={`Portrait de ${mascot.name}`}
          />
        ) : (
          <div className="grid aspect-square place-items-center text-danger">
            <TriangleAlert size={32} />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <h3 className="text-lg font-extrabold group-hover:text-brand-600">{summary.name}</h3>
        {mascot ? (
          <>
            <p className="text-sm text-muted">{excerpt(mascot.personality) || 'Pas encore de personnalité écrite.'}</p>
            <div>
              {mascot.voice.voiceId ? (
                <Badge tone="ok" icon={Mic}>
                  voix choisie
                </Badge>
              ) : (
                <Badge tone="warn" icon={Mic}>
                  voix à choisir
                </Badge>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm whitespace-pre-line text-danger">{summary.error}</p>
        )}
      </div>
    </a>
  );
}

function MascotList() {
  const [mascots, setMascots] = useState<MascotSummary[]>();
  const [error, setError] = useState<string>();
  const { propose } = useClaudePanel();
  const load = useCallback(() => {
    api
      .get<MascotSummary[]>('/api/mascots')
      .then((list) => {
        setMascots(list);
        setError(undefined);
      })
      .catch((reason: unknown) => setError(errorText(reason)));
  }, []);
  useEffect(load, [load]);
  useAtelierEvent((event) => {
    if (event.type === 'change' && event.what === 'mascot') load();
  });
  const create = () => propose(CREATE_PROMPT);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Un personnage dessiné, assumé, avec une vraie personnalité : c’est lui qu’on reconnaît d’une vidéo à l’autre.
        </p>
        <Button variant="primary" icon={Plus} onClick={create}>
          Nouvelle mascotte
        </Button>
      </div>
      {error && <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {!mascots && !error && <Spinner />}
      {mascots?.length === 0 && (
        <EmptyState
          icon={Smile}
          title="Aucune mascotte"
          action={
            <Button variant="primary" icon={Plus} onClick={create}>
              Créer la première avec Claude
            </Button>
          }
        >
          Claude imagine le personnage, le dessine avec le moteur et vérifie ses planches.
        </EmptyState>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {mascots?.map((summary) => (
          <MascotCard key={summary.id} summary={summary} />
        ))}
      </div>
    </div>
  );
}

export function Mascots({ id }: { id?: string }) {
  return id ? <MascotPage key={id} id={id} /> : <MascotList />;
}
