import { z } from 'zod';

/** A slug used for folder names and URLs: lowercase, digits and dashes, never a path. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;
export const Slug = z.string().regex(SLUG_PATTERN, 'identifiant invalide (minuscules, chiffres, tirets)');

/** A #rrggbb color. */
export const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'couleur attendue au format #rrggbb');

export const IsoDate = z.string().datetime({ offset: true });

export const Language = z.enum(['fr', 'en']);
export type Language = z.infer<typeof Language>;

/** Turns any text into a slug (accents removed). Returns '' when nothing usable remains. */
export function slugify(text: string, maxLength = 48): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

export function nowIso(): string {
  return new Date().toISOString();
}
