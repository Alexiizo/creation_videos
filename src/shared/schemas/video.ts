import { z } from 'zod';
import { HexColor, Language, Slug } from './common';
import { VoiceOverrides } from './mascot';

/** Facial expressions the engine can play (presets in src/engine/character/expressions.ts). */
export const EMOTIONS = [
  'neutral',
  'happy',
  'laugh',
  'smug',
  'skeptical',
  'shocked',
  'scared',
  'angry',
  'annoyed',
  'sad',
  'confused',
  'thinking',
  'excited',
  'disgusted',
  'cringe',
  'deadpan',
  'determined',
  'proud',
  'wink',
  'side-eye',
] as const;
export const Emotion = z.enum(EMOTIONS);
export type Emotion = z.infer<typeof Emotion>;

/** Body gestures (hands entering the facecam frame). */
export const GESTURES = [
  'none',
  'point-camera',
  'point-up',
  'point-side',
  'wave',
  'shrug',
  'facepalm',
  'thinking',
  'count',
  'thumbs-up',
  'thumbs-down',
  'hands-cheeks',
  'stop',
  'phone',
  'chef-kiss',
] as const;
export const Gesture = z.enum(GESTURES);
export type Gesture = z.infer<typeof Gesture>;

/** Short face/head actions played once inside a line. */
export const FACE_ACTIONS = ['eye-roll', 'nod', 'head-shake', 'double-take', 'gasp', 'sigh'] as const;
export const FaceAction = z.enum(FACE_ACTIONS);
export type FaceAction = z.infer<typeof FaceAction>;

export const SHOTS = ['wide', 'medium', 'close', 'extreme'] as const;
export const Shot = z.enum(SHOTS);
export type Shot = z.infer<typeof Shot>;

export const EFFECTS = [
  'sweat',
  'anger',
  'sparkle',
  'question',
  'exclaim',
  'hearts',
  'tears',
  'shock-lines',
  'idea',
] as const;
export const Effect = z.enum(EFFECTS);
export type Effect = z.infer<typeof Effect>;

/** Where an overlay sits: above the mascot (mascot moves down), or full frame (cutaway). */
export const OverlayLayout = z.enum(['top', 'cutaway']);

/** A word of the line's text that triggers something (a list item appears, an emoji pops). Matched without accents/case. */
const Cue = z.string().max(40).optional();

export const Overlay = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('card'),
    text: z.string().min(1).max(90),
    tone: z.enum(['brand', 'light', 'dark', 'alert']).default('brand'),
    layout: OverlayLayout.default('top'),
  }),
  z.object({
    kind: z.literal('image'),
    /** Path relative to the video's folder (e.g. "assets/accueil.png"). */
    src: z.string().min(1).max(200),
    frame: z.enum(['phone', 'browser', 'plain']).default('phone'),
    caption: z.string().max(80).optional(),
    layout: OverlayLayout.default('top'),
  }),
  z.object({
    kind: z.literal('list'),
    title: z.string().max(60).optional(),
    items: z
      .array(
        z.object({
          text: z.string().min(1).max(60),
          mark: z.enum(['check', 'cross', 'dot', 'number']).default('dot'),
          at: Cue,
        }),
      )
      .min(1)
      .max(6),
    layout: OverlayLayout.default('top'),
  }),
  z.object({
    kind: z.literal('stat'),
    value: z.string().min(1).max(16),
    label: z.string().min(1).max(70),
    /** Honesty rule: every number shown has its source (site, study, or "nos chiffres"). */
    source: z.string().min(2).max(90),
    layout: OverlayLayout.default('top'),
  }),
  z.object({
    kind: z.literal('chat'),
    title: z.string().max(40).optional(),
    messages: z
      .array(z.object({ from: z.enum(['me', 'them']), text: z.string().min(1).max(90), at: Cue }))
      .min(1)
      .max(6),
    layout: OverlayLayout.default('top'),
  }),
  z.object({
    kind: z.literal('comment'),
    author: z.string().min(1).max(40),
    text: z.string().min(1).max(160),
    /** Honesty rule: only REAL comments received on our videos are shown as comments. */
    real: z.literal(true),
  }),
  z.object({
    kind: z.literal('versus'),
    left: z.object({ title: z.string().min(1).max(24), items: z.array(z.string().min(1).max(40)).min(1).max(4) }),
    right: z.object({ title: z.string().min(1).max(24), items: z.array(z.string().min(1).max(40)).min(1).max(4) }),
    layout: OverlayLayout.default('top'),
  }),
  z.object({
    kind: z.literal('cta'),
    text: z.string().min(1).max(50),
    appName: z.string().min(1).max(30),
    /** Optional logo, relative to the video's folder. */
    logo: z.string().max(200).optional(),
  }),
]);
export type Overlay = z.infer<typeof Overlay>;

export const Line = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,24}$/),
  /** The words said (and shown as captions). */
  text: z.string().min(1).max(220),
  /** What is sent to the voice if different (ElevenLabs v3 audio tags like [sarcastic], pronunciation fixes). */
  speech: z.string().max(300).optional(),
  emotion: Emotion.optional(),
  gesture: Gesture.optional(),
  action: FaceAction.optional(),
  /** Words to punch (zoom + face reaction), copied exactly from `text`. */
  emphasis: z.array(z.string().min(1).max(40)).max(4).optional(),
  shot: Shot.optional(),
  overlay: Overlay.optional(),
  emojis: z
    .array(z.object({ at: z.string().min(1).max(40), emoji: z.string().min(1).max(16) }))
    .max(3)
    .optional(),
  effects: z.array(Effect).max(2).optional(),
  /** Silence after the line, in seconds (default chosen by the engine from punctuation). */
  pauseAfter: z.number().min(0).max(2).optional(),
  /** A note from Alexis for Claude (to do, then delete). */
  note: z.string().max(500).optional(),
});
export type Line = z.infer<typeof Line>;

/** The words sent to the voice: the line's `speech` when given (audio tags, pronunciation), else its text. */
export function spokenText(line: Line): string {
  return line.speech ?? line.text;
}

export const Background = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('room'),
    preset: z.enum(['bedroom', 'office', 'studio-desk']).default('bedroom'),
    time: z.enum(['day', 'evening', 'night']).default('evening'),
  }),
  z.object({
    kind: z.literal('gradient'),
    from: HexColor,
    to: HexColor,
  }),
  z.object({
    kind: z.literal('image'),
    src: z.string().min(1).max(200),
  }),
]);
export type Background = z.infer<typeof Background>;

export const CaptionStyle = z.object({
  style: z.enum(['bold', 'box']).default('bold'),
  maxWords: z.number().int().min(1).max(6).default(3),
  uppercase: z.boolean().default(false),
});

export const Palette = z.object({
  /** Brand color (cards, CTA). */
  brand: HexColor.default('#6d5dfc'),
  /** The highlighted spoken word. */
  highlight: HexColor.default('#ffe14d'),
});

export const PublishKit = z.object({
  caption: z.string().max(2200).default(''),
  hashtags: z
    .array(z.string().regex(/^#[\p{L}\p{N}_]+$/u))
    .max(8)
    .default([]),
  pinnedComment: z.string().max(150).default(''),
  /** Time (s) of the frame used as cover. */
  coverAt: z.number().min(0).optional(),
});

export const VIDEO_STATUSES = ['draft', 'voiced', 'rendered', 'published'] as const;

export const Video = z.object({
  version: z.literal(1).default(1),
  id: Slug,
  title: z.string().min(1).max(120),
  format: z.literal('facecam').default('facecam'),
  language: Language.default('fr'),
  /** Mascot id (workspace/mascots/<id>.json). */
  mascot: Slug,
  /** The angle of this video in one sentence (why someone stops scrolling). */
  angle: z.string().max(300).default(''),
  /** Written hook shown at the top during the first seconds (the "double hook"). */
  hook: z.object({ text: z.string().min(1).max(70), until: z.number().min(0.8).max(6).default(2.8) }).optional(),
  background: Background.default({ kind: 'room', preset: 'bedroom', time: 'evening' }),
  palette: Palette.prefault({}),
  captions: CaptionStyle.prefault({}),
  voice: VoiceOverrides.optional(),
  lines: z.array(Line).min(1).max(40),
  publish: PublishKit.prefault({}),
  status: z.enum(VIDEO_STATUSES).default('draft'),
});
export type Video = z.infer<typeof Video>;
export type VideoInput = z.input<typeof Video>;
