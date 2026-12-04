// Editing a video: its file (script), with the voice and the renders made from it refreshed around the draft.

import { useMemo } from 'react';
import type { SavedVideo, VideoDetail } from '../../shared/api';
import { Video } from '../../shared/schemas/video';
import { api } from '../lib/api';
import { type FileEditor, type FileSource, useFileEditor } from '../lib/editor';

export type VideoEditor = FileEditor<Video, VideoDetail>;

export function useVideoEditor(id: string): VideoEditor {
  const source = useMemo<FileSource<Video, VideoDetail>>(
    () => ({
      schema: Video,
      load: () => api.get<VideoDetail>(`/api/videos/${id}`),
      value: (detail) => detail.video,
      rev: (detail) => detail.rev,
      async store(video, rev, previous) {
        const saved = await api.put<SavedVideo>(`/api/videos/${id}`, { video, rev });
        return { ...previous, video: saved.video, rev: saved.rev };
      },
      scope(event) {
        if (event.type !== 'change' || !('id' in event) || event.id !== id) return undefined;
        if (event.what === 'video') return 'self';
        return event.what === 'voice' || event.what === 'render' ? 'around' : undefined;
      },
    }),
    [id],
  );
  return useFileEditor(source);
}
