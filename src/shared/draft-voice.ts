// While Alexis edits a video, the live preview keeps the real voice of every line whose spoken words did not change,
// and falls back to estimated timings for the lines that did (the server applies the same rule with clip hashes).

import type { VoiceLineTiming } from '../engine/timeline/types';
import { spokenText, type Video } from './schemas/video';

function sameVoice(a: Video, b: Video): boolean {
  return a.mascot === b.mascot && JSON.stringify(a.voice ?? {}) === JSON.stringify(b.voice ?? {});
}

export function draftTimings(
  saved: Video,
  draft: Video,
  timings: Readonly<Record<string, VoiceLineTiming>>,
): Record<string, VoiceLineTiming> {
  if (!sameVoice(saved, draft)) return {};
  const savedWords = new Map(saved.lines.map((line) => [line.id, spokenText(line)]));
  const kept: Record<string, VoiceLineTiming> = {};
  for (const line of draft.lines) {
    const timing = timings[line.id];
    if (timing && savedWords.get(line.id) === spokenText(line)) kept[line.id] = timing;
  }
  return kept;
}
