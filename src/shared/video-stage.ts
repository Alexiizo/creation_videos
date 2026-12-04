// Where a video stands on its way to publication. One definition, used by the Studio's list and by the Pilotage.

import type { VideoFiles, VideoSummary } from './api';

export const VIDEO_STAGES = ['broken', 'voice', 'render', 'ready', 'published'] as const;
export type VideoStage = (typeof VIDEO_STAGES)[number];

/** The MP4 exists and is newer than the last change of the script or the voice. */
export function mp4UpToDate(files: VideoFiles, updatedAt: string): boolean {
  return files.mp4 !== undefined && files.mp4.updatedAt >= updatedAt;
}

export function videoStage(video: VideoSummary): VideoStage {
  if (video.error) return 'broken';
  if (video.status === 'published') return 'published';
  if (video.voiceMissing > 0) return 'voice';
  if (!mp4UpToDate(video.files, video.updatedAt)) return 'render';
  return 'ready';
}
