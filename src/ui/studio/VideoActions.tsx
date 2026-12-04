// The jobs of a video: contact sheet, voice (costs ElevenLabs credits: always confirmed), MP4. Unsaved edits are
// saved first: a job always works on what is on disk.

import { Film, Image, Mic } from 'lucide-react';
import { useState } from 'react';
import type { VideoDetail } from '../../shared/api';
import { ACTIVE_STATUSES, type Job, type JobParamsInput } from '../../shared/schemas/job';
import { Button, Dialog } from '../components/ui';
import { errorText } from '../lib/api';
import { plural } from '../lib/format';
import { useHealth } from '../lib/health';
import { useJobs } from '../lib/jobs';
import { href } from '../lib/router';
import { noteAction } from '../lib/session';
import { useToasts } from '../lib/toasts';

type VideoJob = Extract<JobParamsInput, { kind: 'stills' | 'video' | 'voice' }>;

function isFor(videoId: string, kind: VideoJob['kind']) {
  return (job: Job) => job.params.kind === kind && 'video' in job.params && job.params.video === videoId;
}

export function VideoActions({
  detail,
  dirty,
  canSave,
  save,
}: {
  detail: VideoDetail;
  dirty: boolean;
  canSave: boolean;
  save: () => Promise<boolean>;
}) {
  const { jobs, start } = useJobs();
  const { check } = useHealth();
  const { notify } = useToasts();
  const [dialog, setDialog] = useState<'voice' | 'mute' | undefined>();
  const id = detail.video.id;
  const missing = detail.voice.missing.length;
  const voiceId = detail.video.voice?.voiceId ?? detail.mascot.voice.voiceId;
  const keyOk = check('elevenlabs')?.status === 'ok';
  const running = (kind: VideoJob['kind']) => {
    const latest = jobs.find(isFor(id, kind));
    return latest !== undefined && ACTIVE_STATUSES.has(latest.status);
  };

  const launch = async (params: VideoJob, what: string) => {
    setDialog(undefined);
    try {
      if (dirty && !(await save())) return;
      await start(params);
      noteAction(`a lancé ${what} de ${id}`);
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    }
  };

  const blocked = dirty && !canSave;
  const blockedTitle = blocked ? 'Corrige d’abord les erreurs du script' : undefined;

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        icon={Image}
        busy={running('stills')}
        disabled={blocked}
        title={blockedTitle}
        onClick={() => launch({ kind: 'stills', video: id }, 'la planche')}
      >
        Planche
      </Button>
      <Button
        icon={Mic}
        busy={running('voice')}
        disabled={blocked}
        title={blockedTitle}
        onClick={() => setDialog('voice')}
      >
        Voix{missing > 0 ? ` (${missing})` : ''}
      </Button>
      <Button
        variant="primary"
        icon={Film}
        busy={running('video')}
        disabled={blocked}
        title={blockedTitle}
        onClick={() => (missing > 0 ? setDialog('mute') : launch({ kind: 'video', video: id }, 'le rendu MP4'))}
      >
        Rendu MP4
      </Button>

      <Dialog
        open={dialog === 'voice'}
        title="Générer la voix"
        onClose={() => setDialog(undefined)}
        footer={
          <>
            <Button onClick={() => setDialog(undefined)}>Annuler</Button>
            <Button
              variant="primary"
              icon={Mic}
              disabled={!keyOk || !voiceId || missing === 0}
              onClick={() => launch({ kind: 'voice', video: id }, 'la voix')}
            >
              Générer {plural(missing, 'phrase', 'phrases')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm text-ink-soft">
          {missing === 0 ? (
            <p>Toutes les phrases ont déjà leur voix, à jour avec le texte.</p>
          ) : (
            <p>
              {plural(missing, 'phrase n’a', 'phrases n’ont')} pas de voix à jour. Seules celles-là seront générées :{' '}
              <strong>ça consomme des crédits ElevenLabs</strong>.
            </p>
          )}
          {!keyOk && (
            <p className="rounded-lg bg-warn-soft p-3 text-warn">
              {check('elevenlabs')?.fix ?? 'Clé ElevenLabs absente.'}
            </p>
          )}
          {!voiceId && (
            <p className="rounded-lg bg-warn-soft p-3 text-warn">
              La mascotte « {detail.mascot.name} » n’a pas encore de voix : choisis-en une dans{' '}
              <a className="font-semibold underline" href={href('mascottes', detail.mascot.id)}>
                Mascottes
              </a>
              .
            </p>
          )}
        </div>
      </Dialog>

      <Dialog
        open={dialog === 'mute'}
        title="Rendre sans toute la voix ?"
        onClose={() => setDialog(undefined)}
        footer={
          <>
            <Button onClick={() => setDialog(undefined)}>Annuler</Button>
            <Button variant="primary" icon={Film} onClick={() => launch({ kind: 'video', video: id }, 'le rendu MP4')}>
              Rendre quand même
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">
          {plural(missing, 'phrase n’a', 'phrases n’ont')} pas de voix à jour : elles seront muettes dans le MP4 (les
          lèvres suivent un minutage estimé). Pratique pour vérifier le rythme ; pour publier, génère d’abord la voix.
        </p>
      </Dialog>
    </div>
  );
}
