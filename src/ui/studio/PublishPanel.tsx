// The publishing kit: caption, hashtags, pinned comment, cover — ready to copy — and the rules to respect when posting.

import { Check, ClipboardCopy, ShieldCheck } from 'lucide-react';
import { useId, useState } from 'react';
import type { Video } from '../../shared/schemas/video';
import { Button } from '../components/ui';
import { seconds } from '../lib/format';

const CAPTION_MAX = 2200;
const PINNED_MAX = 150;
const HASHTAG = /^#[\p{L}\p{N}_]+$/u;
const COPIED_MS = 1500;

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      icon={done ? Check : ClipboardCopy}
      disabled={!text}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), COPIED_MS);
      }}
    >
      {done ? 'Copié' : label}
    </Button>
  );
}

export function PublishPanel({
  video,
  now,
  onChange,
}: {
  video: Video;
  now: number;
  onChange: (publish: Video['publish']) => void;
}) {
  const captionId = useId();
  const tagsId = useId();
  const pinnedId = useId();
  const kit = video.publish;
  const [tagsText, setTagsText] = useState(kit.hashtags.join(' '));
  const invalidTags = tagsText.split(/\s+/).filter((tag) => tag && !HASHTAG.test(tag));
  const full = [kit.caption, kit.hashtags.join(' ')].filter(Boolean).join('\n\n');

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="mb-1 flex items-end justify-between gap-2">
          <label htmlFor={captionId} className="label mb-0">
            Légende (les mots cherchés y sont : SEO de TikTok)
          </label>
          <CopyButton text={full} label="Copier légende + hashtags" />
        </div>
        <textarea
          id={captionId}
          className="field min-h-28"
          maxLength={CAPTION_MAX}
          value={kit.caption}
          onChange={(e) => onChange({ ...kit, caption: e.target.value })}
        />
        <p className="mt-1 text-right text-[11px] text-muted">
          {kit.caption.length}/{CAPTION_MAX}
        </p>
      </div>
      <div>
        <label htmlFor={tagsId} className="label">
          Hashtags (3 à 5, séparés par des espaces)
        </label>
        <input
          id={tagsId}
          className="field"
          value={tagsText}
          onChange={(e) => {
            setTagsText(e.target.value);
            const tags = e.target.value.split(/\s+/).filter((tag) => HASHTAG.test(tag));
            onChange({ ...kit, hashtags: tags.slice(0, 8) });
          }}
        />
        {invalidTags.length > 0 && (
          <p className="mt-1 text-xs text-danger">
            Ignorés : {invalidTags.join(' ')} (un hashtag commence par # et n’a ni espace ni ponctuation).
          </p>
        )}
      </div>
      <div>
        <div className="mb-1 flex items-end justify-between gap-2">
          <label htmlFor={pinnedId} className="label mb-0">
            Commentaire épinglé (ouvre le débat)
          </label>
          <CopyButton text={kit.pinnedComment} label="Copier" />
        </div>
        <input
          id={pinnedId}
          className="field"
          maxLength={PINNED_MAX}
          value={kit.pinnedComment}
          onChange={(e) => onChange({ ...kit, pinnedComment: e.target.value })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="label mb-0">Couverture</span>
        <span className="text-sm text-ink-soft">image à {seconds(kit.coverAt ?? 0)}</span>
        <Button size="sm" onClick={() => onChange({ ...kit, coverAt: Math.round(now * 10) / 10 })}>
          Prendre l’instant de l’aperçu ({seconds(now)})
        </Button>
      </div>
      <div className="rounded-xl border border-line bg-paper p-4 text-sm">
        <p className="mb-2 flex items-center gap-2 font-bold">
          <ShieldCheck size={16} className="text-ok" /> Au moment de publier
        </p>
        <ul className="list-disc space-y-1 pl-5 text-ink-soft">
          <li>Active l’étiquette « contenu généré par l’IA » (voix de synthèse).</li>
          <li>Musique : uniquement la bibliothèque commerciale de TikTok (la vidéo fait la promotion d’une app).</li>
          <li>Lien en bio à jour, avec son suivi (UTM) ; le même MP4 part aussi sur Reels et Shorts.</li>
          <li>Épingle le commentaire juste après la publication, et réponds aux premiers commentaires.</li>
        </ul>
      </div>
    </div>
  );
}
