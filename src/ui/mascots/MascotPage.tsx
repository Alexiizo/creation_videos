// A mascot: drawn live by the engine while its look is edited, who it is (Claude reads it before every script), its
// voice, and its contact sheets.

import { ArrowLeft, ExternalLink, Images, RefreshCw, Smile, Sparkles } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { BODY_CROP, FACE_CROP, type StillCell } from '../../engine/character/still';
import { ACTIVE_STATUSES } from '../../shared/schemas/job';
import { type Mascot, MascotLook, type VoiceSettings } from '../../shared/schemas/mascot';
import { EMOTIONS, type Emotion, GESTURES, type Gesture } from '../../shared/schemas/video';
import { SHEET_NAMES, SHEET_TITLES } from '../../shared/sheets';
import { ConflictBanner, SaveBar } from '../components/editing';
import { ChoiceField, Field, RangeField } from '../components/fields';
import { Button, EmptyState, Spinner, Tabs } from '../components/ui';
import { errorText } from '../lib/api';
import { useClaudePanel } from '../lib/claude-panel';
import { useLeaveGuard, useSaveShortcut } from '../lib/hooks';
import { useJobs } from '../lib/jobs';
import { href } from '../lib/router';
import { noteAction, useSessionPart } from '../lib/session';
import { useToasts } from '../lib/toasts';
import { EMOTION_LABELS, GESTURE_LABELS } from '../studio/labels';
import { LookForm } from './LookForm';
import { MascotCanvas } from './MascotCanvas';
import { useMascotEditor } from './useMascotEditor';

const NAME_MAX = 40;
const PERSONALITY_MAX = 2000;
const CATCHPHRASES_MAX = 12;
const CATCHPHRASE_MAX = 120;
const SPOKEN_MAX = 160;
const VOICE_LIBRARY = 'https://elevenlabs.io/app/voice-library';
const PREVIEW = {
  face: { crop: FACE_CROP, width: 600, height: 600 },
  body: { crop: BODY_CROP, width: 600, height: 690 },
};
type Framing = keyof typeof PREVIEW;

const VOICE_RANGES = {
  stability: { label: 'Stabilité (bas = plus expressif)', min: 0, max: 1, step: 0.05 },
  similarity: { label: 'Fidélité à la voix', min: 0, max: 1, step: 0.05 },
  style: { label: 'Style (exagération)', min: 0, max: 1, step: 0.05 },
  speed: { label: 'Vitesse', min: 0.7, max: 1.2, step: 0.01 },
} as const;

const IMPROVE_PROMPT = (name: string) =>
  `Regarde les planches de la mascotte ${name} (render -- sheet) et propose ce qui la rendrait plus reconnaissable et plus expressive en vidéo, en restant fidèle à sa personnalité. Applique ce qui est sûr, puis refais les planches et regarde-les.`;

function LivePreview({ mascot }: { mascot: Mascot }) {
  const [emotion, setEmotion] = useState<Emotion>('happy');
  const [gesture, setGesture] = useState<Gesture>('wave');
  const [text, setText] = useState(mascot.catchphrases[0] ?? '');
  const [framing, setFraming] = useState<Framing>('body');
  const cell = useMemo<StillCell>(() => ({ emotion, gesture, text }), [emotion, gesture, text]);
  const view = PREVIEW[framing];
  return (
    <div className="card flex flex-col gap-3 p-3">
      <div className="overflow-hidden rounded-xl bg-paper">
        <MascotCanvas
          mascot={mascot}
          cell={cell}
          crop={view.crop}
          width={view.width}
          height={view.height}
          animate
          label={`${mascot.name} dit « ${text || '…'} »`}
        />
      </div>
      <Tabs<Framing>
        items={[
          { id: 'body', label: 'Buste' },
          { id: 'face', label: 'Visage' },
        ]}
        value={framing}
        onChange={setFraming}
      />
      <div className="grid grid-cols-2 gap-3">
        <ChoiceField
          compact
          label="Émotion"
          value={emotion}
          options={EMOTIONS}
          labels={EMOTION_LABELS}
          onChange={(value) => value && setEmotion(value)}
        />
        <ChoiceField
          compact
          label="Geste"
          value={gesture}
          options={GESTURES}
          labels={GESTURE_LABELS}
          onChange={(value) => value && setGesture(value)}
        />
      </div>
      <Field label="Ce qu’elle dit (les lèvres suivent)">
        {(id) => (
          <input
            id={id}
            className="field"
            value={text}
            maxLength={SPOKEN_MAX}
            onChange={(e) => setText(e.target.value)}
          />
        )}
      </Field>
    </div>
  );
}

function VoiceForm({ voice, onChange }: { voice: VoiceSettings; onChange: (voice: VoiceSettings) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Identifiant de la voix ElevenLabs"
        hint="Choisis une voix dans la bibliothèque ElevenLabs, copie son identifiant ici."
      >
        {(id) => (
          <input
            id={id}
            className="field font-mono"
            value={voice.voiceId}
            maxLength={64}
            placeholder="ex. 21m00Tcm4TlvDq8ikWAM"
            onChange={(e) => onChange({ ...voice, voiceId: e.target.value.trim() })}
          />
        )}
      </Field>
      <Field label="Modèle">
        {(id) => (
          <input
            id={id}
            className="field font-mono"
            value={voice.model}
            maxLength={64}
            onChange={(e) => onChange({ ...voice, model: e.target.value.trim() })}
          />
        )}
      </Field>
      {(Object.keys(VOICE_RANGES) as (keyof typeof VOICE_RANGES)[]).map((key) => {
        const { label, ...range } = VOICE_RANGES[key];
        return (
          <RangeField
            key={key}
            label={label}
            {...range}
            value={voice[key]}
            format={(value) => value.toFixed(2).replace('.', ',')}
            onChange={(value) => onChange({ ...voice, [key]: value })}
          />
        );
      })}
      <p className="text-xs text-muted sm:col-span-2">
        <a
          className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
          href={VOICE_LIBRARY}
          target="_blank"
          rel="noreferrer"
        >
          <ExternalLink size={12} /> Bibliothèque de voix ElevenLabs
        </a>{' '}
        · Changer la voix ou ses réglages remet à faire la voix de toutes ses vidéos (payant).
      </p>
    </div>
  );
}

export function MascotPage({ id }: { id: string }) {
  const editor = useMascotEditor(id);
  const { detail, draft, valid, dirty } = editor;
  const { notify } = useToasts();
  const { jobs, start } = useJobs();
  const { propose } = useClaudePanel();
  // The preview only draws the look: it follows the draft even while another field (the name) is being fixed.
  const shown = useMemo(() => {
    const look = MascotLook.safeParse(draft?.look);
    return draft && look.success ? { ...draft, look: look.data } : detail?.mascot;
  }, [draft, detail]);
  useSessionPart('mascot', { selection: `mascotte ${id}` });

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

  const sheetsRunning = jobs.some(
    (job) => job.params.kind === 'sheets' && job.params.mascot === id && ACTIVE_STATUSES.has(job.status),
  );
  const remakeSheets = async () => {
    try {
      if (dirty && !(await save())) return;
      await start({ kind: 'sheets', mascot: id });
      noteAction(`a lancé les planches de ${id}`);
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    }
  };

  if (editor.loadError && !detail) {
    return (
      <div className="p-6">
        <EmptyState
          icon={Smile}
          title="Cette mascotte ne s’ouvre pas"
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
  if (!detail || !draft || !shown) {
    return (
      <div className="grid h-64 place-items-center">
        <Spinner size={24} />
      </div>
    );
  }
  const set = (change: Partial<Mascot>) => editor.update((mascot) => ({ ...mascot, ...change }));
  const issueText = editor.issues.map((issue) => `${issue.path.join('.')} : ${issue.message}`);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 pb-28 md:p-6 md:pb-28">
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={href('mascottes')}
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft size={16} /> Mascottes
        </a>
        <h2 className="min-w-0 flex-1 truncate text-2xl font-black">{draft.name || id}</h2>
        <Button icon={Sparkles} onClick={() => propose(IMPROVE_PROMPT(draft.name))}>
          Demander à Claude
        </Button>
        <Button
          variant="primary"
          icon={Images}
          busy={sheetsRunning}
          disabled={dirty && !valid}
          onClick={() => void remakeSheets()}
        >
          Refaire les planches
        </Button>
      </div>
      <ConflictBanner
        subject="La mascotte"
        editor={editor}
        onError={(e) => notify({ kind: 'error', text: errorText(e) })}
      />
      {issueText.length > 0 && (
        <ul className="list-disc rounded-lg bg-danger-soft py-2 pr-3 pl-8 text-xs text-danger" role="alert">
          {issueText.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}

      <div className="grid gap-6 @3xl:grid-cols-[minmax(240px,320px)_1fr] @6xl:grid-cols-[minmax(280px,400px)_1fr]">
        <div className="mx-auto w-full max-w-[300px] @3xl:sticky @3xl:top-4 @3xl:mx-0 @3xl:max-w-none @3xl:self-start">
          <LivePreview mascot={shown} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <section className="card flex flex-col gap-4 p-4" aria-labelledby="mascot-identity">
            <h3 id="mascot-identity" className="font-extrabold">
              Qui est {draft.name || 'cette mascotte'}
            </h3>
            <Field label="Nom">
              {(fieldId) => (
                <input
                  id={fieldId}
                  className="field"
                  value={draft.name}
                  maxLength={NAME_MAX}
                  onChange={(e) => set({ name: e.target.value })}
                />
              )}
            </Field>
            <Field
              label="Personnalité"
              hint="Claude la lit avant d’écrire chaque script : attitude, façon de parler, ce qu’elle défend."
            >
              {(fieldId) => (
                <textarea
                  id={fieldId}
                  className="field min-h-28"
                  value={draft.personality}
                  maxLength={PERSONALITY_MAX}
                  onChange={(e) => set({ personality: e.target.value })}
                />
              )}
            </Field>
            <Field
              label="Ses expressions à elle (une par ligne)"
              hint={`Sa signature verbale, ${CATCHPHRASES_MAX} au plus.`}
            >
              {(fieldId) => (
                <textarea
                  id={fieldId}
                  className="field min-h-24"
                  value={draft.catchphrases.join('\n')}
                  onChange={(e) =>
                    set({
                      catchphrases: e.target.value
                        .split('\n')
                        .slice(0, CATCHPHRASES_MAX)
                        .map((l) => l.slice(0, CATCHPHRASE_MAX)),
                    })
                  }
                  onBlur={() => set({ catchphrases: draft.catchphrases.map((l) => l.trim()).filter(Boolean) })}
                />
              )}
            </Field>
          </section>
          <section className="card p-4" aria-labelledby="mascot-look">
            <h3 id="mascot-look" className="mb-4 font-extrabold">
              Apparence
            </h3>
            <LookForm look={draft.look} onChange={(look) => set({ look })} />
          </section>
          <section className="card p-4" aria-labelledby="mascot-voice">
            <h3 id="mascot-voice" className="mb-4 font-extrabold">
              Voix
            </h3>
            <VoiceForm voice={draft.voice} onChange={(voice) => set({ voice })} />
          </section>
          <section className="card p-4" aria-labelledby="mascot-sheets">
            <h3 id="mascot-sheets" className="mb-1 font-extrabold">
              Planches
            </h3>
            <p className="mb-4 text-sm text-muted">
              Toutes les expressions, gestes et effets, dessinés par le moteur des vidéos.
            </p>
            <div className="flex flex-col gap-4">
              {SHEET_NAMES.map((name) => {
                const sheet = detail.sheets[name];
                return sheet ? (
                  <a
                    key={name}
                    href={sheet.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block overflow-hidden rounded-xl border border-line"
                  >
                    <img
                      src={sheet.url}
                      alt={`${draft.name} — ${SHEET_TITLES[name]}`}
                      className="w-full"
                      loading="lazy"
                    />
                  </a>
                ) : (
                  <p key={name} className="rounded-lg bg-paper p-3 text-sm text-muted">
                    {SHEET_TITLES[name]} : pas encore de planche.
                  </p>
                );
              })}
            </div>
          </section>
        </div>
      </div>
      <SaveBar editor={editor} onSave={() => void save()} />
    </div>
  );
}
