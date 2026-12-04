// The voice of a video: one audio clip per line, with the time of every character (ElevenLabs alignment). The
// manifest remembers what each clip was made from, so only changed lines are regenerated (credits cost money).

import { z } from 'zod';

export const CharTiming = z.object({ char: z.string(), start: z.number().min(0), end: z.number().min(0) });

export const VoiceClip = z.object({
  /** Hash of everything the clip depends on (text, voice, settings). */
  hash: z.string().min(8).max(128),
  /** File name in the video's voice folder. */
  file: z.string().regex(/^[a-z0-9-]{1,24}\.mp3$/),
  duration: z.number().positive(),
  chars: z.array(CharTiming),
});
export type VoiceClip = z.infer<typeof VoiceClip>;

export const VoiceManifest = z.object({
  version: z.literal(1).default(1),
  lines: z.record(z.string(), VoiceClip).default({}),
});
export type VoiceManifest = z.infer<typeof VoiceManifest>;
