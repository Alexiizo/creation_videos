// The settings of a whole video: title, angle, written hook, room, colors, captions.

import type { Video } from '../../shared/schemas/video';
import { ColorField, Field } from '../components/fields';

const HOOK_MAX = 70;
const HOOK_SECONDS = { min: 0.8, max: 6, step: 0.1 };
const ROOM_PRESETS = { bedroom: 'Chambre', office: 'Bureau', 'studio-desk': 'Bureau de créateur' } as const;
const ROOM_TIMES = { day: 'Jour', evening: 'Soir', night: 'Nuit' } as const;
const CAPTION_STYLES = { bold: 'Gras contouré', box: 'Encadré' } as const;

export function VideoSettings({ video, onChange }: { video: Video; onChange: (change: Partial<Video>) => void }) {
  const room = video.background.kind === 'room' ? video.background : undefined;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Titre (pour toi)">
        {(id) => (
          <input
            id={id}
            className="field"
            value={video.title}
            maxLength={120}
            onChange={(e) => onChange({ title: e.target.value })}
          />
        )}
      </Field>
      <Field label="Angle (pourquoi on s’arrête de scroller)">
        {(id) => (
          <input
            id={id}
            className="field"
            value={video.angle}
            maxLength={300}
            onChange={(e) => onChange({ angle: e.target.value })}
          />
        )}
      </Field>
      <Field
        label="Accroche écrite (en haut, dès la 1re image)"
        hint={`${video.hook?.text.length ?? 0}/${HOOK_MAX} caractères`}
      >
        {(id) => (
          <input
            id={id}
            className="field"
            value={video.hook?.text ?? ''}
            maxLength={HOOK_MAX}
            placeholder="ex. Laisser en « vu », c’est pire que ne pas répondre ?"
            onChange={(e) =>
              onChange({ hook: e.target.value ? { text: e.target.value, until: video.hook?.until ?? 2.8 } : undefined })
            }
          />
        )}
      </Field>
      <Field label="L’accroche reste (secondes)">
        {(id) => (
          <input
            id={id}
            type="number"
            className="field"
            disabled={!video.hook}
            min={HOOK_SECONDS.min}
            max={HOOK_SECONDS.max}
            step={HOOK_SECONDS.step}
            value={video.hook?.until ?? 2.8}
            onChange={(e) => video.hook && onChange({ hook: { ...video.hook, until: Number(e.target.value) } })}
          />
        )}
      </Field>
      {room ? (
        <>
          <Field label="Décor">
            {(id) => (
              <select
                id={id}
                className="field"
                value={room.preset}
                onChange={(e) =>
                  onChange({ background: { ...room, preset: e.target.value as keyof typeof ROOM_PRESETS } })
                }
              >
                {Object.entries(ROOM_PRESETS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Moment">
            {(id) => (
              <select
                id={id}
                className="field"
                value={room.time}
                onChange={(e) => onChange({ background: { ...room, time: e.target.value as keyof typeof ROOM_TIMES } })}
              >
                {Object.entries(ROOM_TIMES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </>
      ) : (
        <p className="text-sm text-muted sm:col-span-2">
          Décor : {video.background.kind === 'gradient' ? 'dégradé' : 'image'} (modifiable par Claude).
        </p>
      )}
      <ColorField
        label="Couleur de marque (cartes, appel à l’action)"
        value={video.palette.brand}
        onChange={(brand) => onChange({ palette: { ...video.palette, brand } })}
      />
      <ColorField
        label="Couleur du mot dit"
        value={video.palette.highlight}
        onChange={(highlight) => onChange({ palette: { ...video.palette, highlight } })}
      />
      <Field label="Sous-titres">
        {(id) => (
          <select
            id={id}
            className="field"
            value={video.captions.style}
            onChange={(e) =>
              onChange({ captions: { ...video.captions, style: e.target.value as keyof typeof CAPTION_STYLES } })
            }
          >
            {Object.entries(CAPTION_STYLES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
        <input
          type="checkbox"
          className="h-4 w-4 accent-brand-500"
          checked={video.captions.uppercase}
          onChange={(e) => onChange({ captions: { ...video.captions, uppercase: e.target.checked } })}
        />
        Sous-titres en majuscules
      </label>
    </div>
  );
}
