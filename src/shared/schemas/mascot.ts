import { z } from 'zod';
import { HexColor, Slug } from './common';

export const Species = z.enum(['human', 'creature']);
export const HeadShape = z.enum(['round', 'oval', 'bean', 'square']);
export const EyeStyle = z.enum(['big', 'dot']);
export const NoseStyle = z.enum(['button', 'soft', 'line', 'none']);
export const EarStyle = z.enum(['human', 'none', 'cat', 'bear', 'bunny']);
export const HairStyle = z.enum([
  'none',
  'short',
  'messy',
  'curly',
  'sidepart',
  'bob',
  'long',
  'bun',
  'buzz',
  'ponytail',
  'tuft',
]);
export const OutfitKind = z.enum(['hoodie', 'tshirt', 'shirt', 'jacket', 'sweater', 'none']);
export const Accessory = z.enum([
  'glasses',
  'round-glasses',
  'sunglasses',
  'cap',
  'beanie',
  'headphones',
  'earrings',
  'freckles',
  'beard',
  'mustache',
]);

export type Species = z.infer<typeof Species>;
export type HeadShape = z.infer<typeof HeadShape>;
export type EyeStyle = z.infer<typeof EyeStyle>;
export type NoseStyle = z.infer<typeof NoseStyle>;
export type EarStyle = z.infer<typeof EarStyle>;
export type HairStyle = z.infer<typeof HairStyle>;
export type OutfitKind = z.infer<typeof OutfitKind>;
export type Accessory = z.infer<typeof Accessory>;

export const MascotLook = z.object({
  species: Species.default('human'),
  skin: HexColor,
  headShape: HeadShape.default('round'),
  /** Head width and height factors (1 = default proportions). */
  headWidth: z.number().min(0.8).max(1.25).default(1),
  headHeight: z.number().min(0.85).max(1.25).default(1.04),
  eyes: z
    .object({
      style: EyeStyle.default('big'),
      size: z.number().min(0.7).max(1.4).default(1),
      spacing: z.number().min(0.8).max(1.25).default(1),
      iris: HexColor.default('#3a2a20'),
    })
    .prefault({}),
  brows: z
    .object({
      thickness: z.number().min(0.5).max(1.8).default(1),
      color: HexColor.default('#2a1d16'),
    })
    .prefault({}),
  nose: NoseStyle.default('button'),
  ears: EarStyle.default('human'),
  hair: z
    .object({
      style: HairStyle.default('messy'),
      color: HexColor.default('#2a1d16'),
    })
    .prefault({}),
  outfit: z
    .object({
      kind: OutfitKind.default('hoodie'),
      color: HexColor.default('#5b5ff0'),
      accent: HexColor.default('#ffffff'),
    })
    .prefault({}),
  accessories: z.array(Accessory).default([]),
  accessoryColor: HexColor.default('#1e1a2b'),
  outline: z
    .object({
      width: z.number().min(0).max(14).default(6.5),
      color: HexColor.default('#1e1a2b'),
    })
    .prefault({}),
  blush: z.number().min(0).max(1).default(0.35),
});
export type MascotLook = z.infer<typeof MascotLook>;

const VOICE_FIELDS = {
  /** ElevenLabs voice id. Empty → the Atelier asks for one before generating. */
  voiceId: z.string().max(64),
  model: z.string().max(64),
  stability: z.number().min(0).max(1),
  similarity: z.number().min(0).max(1),
  style: z.number().min(0).max(1),
  speed: z.number().min(0.7).max(1.2),
};

export const VoiceSettings = z.object({
  provider: z.literal('elevenlabs').default('elevenlabs'),
  voiceId: VOICE_FIELDS.voiceId.default(''),
  model: VOICE_FIELDS.model.default('eleven_multilingual_v2'),
  stability: VOICE_FIELDS.stability.default(0.4),
  similarity: VOICE_FIELDS.similarity.default(0.75),
  style: VOICE_FIELDS.style.default(0.35),
  speed: VOICE_FIELDS.speed.default(1.05),
});

/** A video's own voice settings: only what differs from its mascot. No defaults: absent means "the mascot's". */
export const VoiceOverrides = z.object(VOICE_FIELDS).partial();
export type VoiceSettings = z.infer<typeof VoiceSettings>;

export const Mascot = z.object({
  id: Slug,
  name: z.string().min(1).max(40),
  /** Who the mascot is: personality, attitude, how it talks. Read by Claude before writing any script. */
  personality: z.string().max(2000).default(''),
  /** Words or phrasings the mascot uses (its verbal signature). */
  catchphrases: z.array(z.string().max(120)).max(12).default([]),
  look: MascotLook,
  voice: VoiceSettings.prefault({}),
});
export type Mascot = z.infer<typeof Mascot>;
export type MascotInput = z.input<typeof Mascot>;
