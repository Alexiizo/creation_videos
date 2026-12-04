// The fonts every frame uses. Loaded explicitly (FontFace) before drawing: a canvas never waits for a font, so a frame
// drawn before the font is ready would silently use a fallback.

export const FONT = {
  display: '"Inter Display", "Inter", "Noto Color Emoji", system-ui, sans-serif',
  emoji: '"Noto Color Emoji"',
  hand: '"Caveat", cursive',
  serif: '"Fraunces", Georgia, serif',
} as const;

interface FontFile {
  family: string;
  file: string;
  weight: string;
}

/** The font files, in assets/fonts/ (served at /fonts/). */
export const FONT_FILES: readonly FontFile[] = [
  { family: 'Inter Display', file: 'InterDisplay-Black.otf', weight: '900' },
  { family: 'Inter Display', file: 'InterDisplay-ExtraBold.otf', weight: '800' },
  { family: 'Inter Display', file: 'InterDisplay-SemiBold.otf', weight: '600' },
  { family: 'Caveat', file: 'caveat-latin-700-normal.woff2', weight: '700' },
  { family: 'Fraunces', file: 'fraunces-latin-700-normal.woff2', weight: '700' },
];

/** Loads every font from `baseUrl` (e.g. "/fonts/") and registers it in `document.fonts`. */
export async function loadFonts(baseUrl: string): Promise<void> {
  await Promise.all(
    FONT_FILES.map(async ({ family, file, weight }) => {
      const face = new FontFace(family, `url(${baseUrl}${file})`, { weight });
      await face.load();
      document.fonts.add(face);
    }),
  );
}

/**
 * Emoji glyphs live in subsets that the browser downloads on demand (the stylesheet is linked by the page). A canvas
 * never triggers that download: load the glyphs a video uses before drawing it.
 */
export async function loadGlyphs(texts: readonly string[]): Promise<void> {
  const text = texts.join('');
  if (text.trim() === '') return;
  await document.fonts.load(`100px ${FONT.emoji}`, text);
}
