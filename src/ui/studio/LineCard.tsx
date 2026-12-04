// One line of the script: the words, how the mascot says them (emotion, gesture, shot), the insert, a note for Claude.

import { ArrowDown, ArrowUp, Braces, Copy, Mic, MicOff, Play, StickyNote, Trash2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { TimedLine } from '../../engine/timeline/types';
import { EMOTIONS, FACE_ACTIONS, GESTURES, Line, SHOTS } from '../../shared/schemas/video';
import { ChoiceField } from '../components/fields';
import { Badge, Button, IconButton } from '../components/ui';
import type { Issue } from '../lib/editor';
import { clock } from '../lib/format';
import { ACTION_LABELS, EMOTION_LABELS, GESTURE_LABELS, overlaySummary, SHOT_LABELS } from './labels';

const TEXT_MAX = 220;
const EMPHASIS_MAX = 4;

interface LineCardProps {
  line: Line;
  index: number;
  count: number;
  timed: TimedLine | undefined;
  current: boolean;
  voiced: boolean;
  issues: Issue[];
  onChange: (line: Line) => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onPlay: () => void;
}

/** The whole line as JSON, for what the form does not show (insert, emojis, effects, speech, pause). */
function JsonEditor({ line, onApply }: { line: Line; onApply: (line: Line) => void }) {
  const id = useId();
  const [text, setText] = useState(() => JSON.stringify(line, null, 2));
  const [error, setError] = useState<string>();
  useEffect(() => setText(JSON.stringify(line, null, 2)), [line]);
  const apply = () => {
    try {
      const parsed = Line.safeParse(JSON.parse(text));
      if (!parsed.success) {
        setError(parsed.error.issues.map((i) => `${i.path.join('.') || 'phrase'} : ${i.message}`).join('\n'));
        return;
      }
      setError(undefined);
      onApply({ ...parsed.data, id: line.id });
    } catch (reason) {
      setError(`JSON illisible : ${reason instanceof Error ? reason.message : String(reason)}`);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="label">
        La phrase en JSON (insert, émojis, effets, voix, pause) — format : src/shared/schemas/video.ts
      </label>
      <textarea
        id={id}
        className="field min-h-56 font-mono text-xs"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {error && <p className="whitespace-pre-line text-xs text-danger">{error}</p>}
      <div>
        <Button size="sm" variant="primary" onClick={apply}>
          Appliquer
        </Button>
      </div>
    </div>
  );
}

export function LineCard({
  line,
  index,
  count,
  timed,
  current,
  voiced,
  issues,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  onPlay,
}: LineCardProps) {
  const textId = useId();
  const emphasisId = useId();
  const noteId = useId();
  const [advanced, setAdvanced] = useState(false);
  const [noteOpen, setNoteOpen] = useState(Boolean(line.note));
  const set = (change: Partial<Line>) => onChange({ ...line, ...change });

  return (
    <article
      aria-label={`Phrase ${index + 1}`}
      className={`card @container flex flex-col gap-3 p-4 transition-shadow ${current ? 'ring-2 ring-brand-500' : ''} ${issues.length > 0 ? 'border-danger/40' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-ink font-display text-sm font-black text-white">
          {index + 1}
        </span>
        {timed && <span className="font-mono text-xs text-muted tabular-nums">{clock(timed.start)}</span>}
        <IconButton icon={Play} size="sm" label="Lire depuis cette phrase" onClick={onPlay} />
        {voiced ? (
          <Badge tone="ok" icon={Mic}>
            voix à jour
          </Badge>
        ) : (
          <Badge tone="warn" icon={MicOff}>
            voix à faire
          </Badge>
        )}
        <div className="ml-auto flex shrink-0 items-center">
          <IconButton icon={ArrowUp} size="sm" label="Monter" disabled={index === 0} onClick={() => onMove(-1)} />
          <IconButton
            icon={ArrowDown}
            size="sm"
            label="Descendre"
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          />
          <IconButton icon={Copy} size="sm" label="Dupliquer" onClick={onDuplicate} />
          <IconButton icon={Trash2} size="sm" label="Supprimer la phrase" disabled={count === 1} onClick={onRemove} />
        </div>
      </div>

      <div>
        <label htmlFor={textId} className="sr-only">
          Ce que dit la mascotte
        </label>
        <textarea
          id={textId}
          className="field min-h-16 resize-y text-[15px] leading-snug"
          value={line.text}
          maxLength={TEXT_MAX}
          onChange={(e) => set({ text: e.target.value })}
        />
        <p className="mt-1 text-right text-[11px] text-muted tabular-nums">
          {line.text.length}/{TEXT_MAX}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
        <ChoiceField
          compact
          label="Émotion"
          value={line.emotion}
          options={EMOTIONS}
          labels={EMOTION_LABELS}
          empty="Auto"
          onChange={(emotion) => set({ emotion })}
        />
        <ChoiceField
          compact
          label="Geste"
          value={line.gesture}
          options={GESTURES}
          labels={GESTURE_LABELS}
          empty="Auto"
          onChange={(gesture) => set({ gesture })}
        />
        <ChoiceField
          compact
          label="Plan"
          value={line.shot}
          options={SHOTS}
          labels={SHOT_LABELS}
          empty="Auto"
          onChange={(shot) => set({ shot })}
        />
        <ChoiceField
          compact
          label="Action"
          value={line.action}
          options={FACE_ACTIONS}
          labels={ACTION_LABELS}
          empty="Aucune"
          onChange={(action) => set({ action })}
        />
      </div>

      <div>
        <label htmlFor={emphasisId} className="label">
          Mots forts (zoom + réaction), séparés par des virgules
        </label>
        <input
          id={emphasisId}
          className="field"
          value={(line.emphasis ?? []).join(', ')}
          placeholder="ex. pire, ignorer"
          onChange={(e) => {
            const words = e.target.value
              .split(',')
              .map((w) => w.trim())
              .filter(Boolean)
              .slice(0, EMPHASIS_MAX);
            set({ emphasis: words.length > 0 ? words : undefined });
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="label mb-0">Insert</span>
        <span className="text-ink-soft">{line.overlay ? overlaySummary(line.overlay) : 'aucun'}</span>
        {line.emojis && line.emojis.length > 0 && <span>{line.emojis.map((e) => e.emoji).join(' ')}</span>}
        <span className="flex-1" />
        <Button size="sm" variant="ghost" icon={Braces} aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
          {advanced ? 'Fermer le JSON' : 'Tout modifier (JSON)'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={StickyNote}
          aria-expanded={noteOpen}
          onClick={() => setNoteOpen(!noteOpen)}
        >
          Note pour Claude
        </Button>
      </div>

      {advanced && <JsonEditor line={line} onApply={onChange} />}

      {noteOpen && (
        <div className="rounded-lg bg-note p-3">
          <label htmlFor={noteId} className="label text-warn">
            Note pour Claude (il la fait, puis l’efface)
          </label>
          <textarea
            id={noteId}
            className="field min-h-14 bg-white/70"
            value={line.note ?? ''}
            placeholder="ex. plus énervée ici, et un insert avec la capture de l’app"
            onChange={(e) => set({ note: e.target.value || undefined })}
          />
        </div>
      )}

      {issues.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-danger" role="alert">
          {issues.map((issue) => (
            <li key={`${issue.path.join('.')}:${issue.message}`}>
              {issue.path.slice(2).join('.') || 'phrase'} : {issue.message}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
