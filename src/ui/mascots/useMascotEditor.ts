// Editing a mascot: its file, with its contact sheets refreshed around the draft.

import { useMemo } from 'react';
import type { MascotDetail } from '../../shared/api';
import { Mascot } from '../../shared/schemas/mascot';
import { api } from '../lib/api';
import { type FileEditor, type FileSource, useFileEditor } from '../lib/editor';

export type MascotEditor = FileEditor<Mascot, MascotDetail>;

export function useMascotEditor(id: string): MascotEditor {
  const source = useMemo<FileSource<Mascot, MascotDetail>>(
    () => ({
      schema: Mascot,
      load: () => api.get<MascotDetail>(`/api/mascots/${id}`),
      value: (detail) => detail.mascot,
      rev: (detail) => detail.rev,
      store: (mascot, rev) => api.put<MascotDetail>(`/api/mascots/${id}`, { mascot, rev }),
      scope(event) {
        if (event.type !== 'change' || !('id' in event) || event.id !== id) return undefined;
        if (event.what === 'mascot') return 'self';
        return event.what === 'sheet' ? 'around' : undefined;
      },
    }),
    [id],
  );
  return useFileEditor(source);
}
