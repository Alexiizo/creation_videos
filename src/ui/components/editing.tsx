// What every editor shows around its draft: the bar to save or drop the changes, and the banner when the file changed
// elsewhere (Claude, a job, another tab) while it was being edited.

import { RefreshCw, Save, Undo2 } from 'lucide-react';
import type { FileEditor } from '../lib/editor';
import { Button } from './ui';

export function ConflictBanner<T, D>({
  subject,
  editor,
  onError,
}: {
  /** "La vidéo", "La mascotte". */
  subject: string;
  editor: FileEditor<T, D>;
  onError: (error: unknown) => void;
}) {
  if (!editor.conflict) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-xl border border-warn/30 bg-warn-soft p-3 text-sm text-warn"
      role="alert"
    >
      <span className="flex-1">
        {subject} a été modifiée ailleurs (Claude, un travail, un autre onglet) pendant que tu l’éditais.
      </span>
      <Button size="sm" icon={RefreshCw} onClick={() => void editor.reload()}>
        Prendre leur version
      </Button>
      <Button
        size="sm"
        variant="danger"
        disabled={!editor.valid}
        onClick={() => void editor.save({ overwrite: true }).catch(onError)}
      >
        Garder la mienne
      </Button>
    </div>
  );
}

export function SaveBar<T, D>({ editor, onSave }: { editor: FileEditor<T, D>; onSave: () => void }) {
  if (!editor.dirty) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 px-4 py-3 shadow-[var(--shadow-pop)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
        <p className="flex-1 text-sm font-semibold">
          Modifications non enregistrées
          {!editor.valid && (
            <span className="ml-2 font-normal text-danger">— {editor.issues.length} erreur(s) à corriger</span>
          )}
        </p>
        <Button icon={Undo2} onClick={editor.discard}>
          Annuler
        </Button>
        <Button variant="primary" icon={Save} busy={editor.saving} disabled={!editor.valid} onClick={onSave}>
          Enregistrer (Ctrl+S)
        </Button>
      </div>
    </div>
  );
}
