// What the jobs produced for a video: the contact sheet to check, the MP4, the cover.

import { Download, ExternalLink, Film, Image } from 'lucide-react';
import type { FileRef, VideoFiles } from '../../shared/api';
import { EmptyState } from '../components/ui';
import { ago, bytes } from '../lib/format';

function FileLinks({ file, name }: { file: FileRef; name: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
      <span>
        {bytes(file.bytes)} · {ago(file.updatedAt)}
      </span>
      <a
        className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
        href={file.url}
        target="_blank"
        rel="noreferrer"
      >
        <ExternalLink size={12} /> Ouvrir en grand
      </a>
      <a
        className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
        href={file.url}
        download={name}
      >
        <Download size={12} /> Télécharger
      </a>
    </div>
  );
}

export function RendersPanel({ files, videoId, stale }: { files: VideoFiles; videoId: string; stale: boolean }) {
  if (!files.stills && !files.mp4) {
    return (
      <EmptyState icon={Image} title="Rien de rendu pour l’instant">
        Lance « Planche » pour voir une image par phrase (avec les zones couvertes par TikTok), puis « Rendu MP4 ».
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {stale && (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
          Le script a changé depuis ce rendu : relance-le pour voir la version actuelle.
        </p>
      )}
      {files.mp4 && (
        <section className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 font-extrabold">
            <Film size={16} /> MP4 (1080 × 1920)
          </h3>
          <video
            key={files.mp4.url}
            src={files.mp4.url}
            controls
            playsInline
            className="max-h-[70vh] w-full max-w-sm rounded-xl bg-ink"
            poster={files.cover?.url}
          >
            <track kind="captions" />
          </video>
          <FileLinks file={files.mp4} name={`${videoId}.mp4`} />
        </section>
      )}
      {files.stills && (
        <section className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 font-extrabold">
            <Image size={16} /> Planche (zones TikTok en rouge)
          </h3>
          <a href={files.stills.url} target="_blank" rel="noreferrer">
            <img
              src={files.stills.url}
              alt="Planche : une vue par phrase de la vidéo"
              className="w-full rounded-xl border border-line"
            />
          </a>
          <FileLinks file={files.stills} name={`${videoId}-planche.png`} />
        </section>
      )}
      {files.cover && (
        <section className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 font-extrabold">
            <Image size={16} /> Couverture
          </h3>
          <img src={files.cover.url} alt="Couverture de la vidéo" className="w-40 rounded-xl border border-line" />
          <FileLinks file={files.cover} name={`${videoId}-couverture.png`} />
        </section>
      )}
    </div>
  );
}
