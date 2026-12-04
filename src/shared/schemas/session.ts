// What Alexis has open in the Atelier, saved to workspace/.atelier/session.json so that Claude Code (through the
// session hook, scripts/session-hook.mjs) understands "here", "this video", "what I just did". Keep the field names.

import { z } from 'zod';
import { IsoDate, Slug } from './common';

export const MODULES = [
  'pilotage',
  'radar',
  'projets',
  'studio',
  'mascottes',
  'prospection',
  'savoir',
  'reglages',
] as const;
export const Module = z.enum(MODULES);
export type Module = z.infer<typeof Module>;

/** Recent actions kept for the hook. */
export const MAX_RECENT = 12;

/** Sent by the interface when what is open changes. */
export const SessionUpdate = z.object({
  module: Module,
  project: Slug.optional(),
  video: Slug.optional(),
  /** Line id of the open video. */
  line: z
    .string()
    .regex(/^[a-z0-9-]{1,24}$/)
    .optional(),
  /** Playhead of the preview, in seconds. */
  time: z.number().min(0).max(3600).optional(),
  selection: z.string().max(300).optional(),
  /** What Alexis is typing to Claude (not sent yet). */
  draft: z.string().max(2000).optional(),
  /** Something Alexis just did, in French ("a enregistré la vidéo demo"). */
  action: z.string().min(1).max(200).optional(),
});
export type SessionUpdate = z.infer<typeof SessionUpdate>;

export const SessionState = SessionUpdate.omit({ action: true }).extend({
  updatedAt: IsoDate,
  recent: z.array(z.object({ at: IsoDate, what: z.string().max(200) })).max(MAX_RECENT),
});
export type SessionState = z.infer<typeof SessionState>;
