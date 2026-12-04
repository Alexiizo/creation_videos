// From letters to mouth shapes (visemes). Cartoon lip sync does not need phonetics: it needs the right OPEN / ROUND /
// CLOSED rhythm at the right time. With a real voice, times come from ElevenLabs' character alignment; without one,
// they are estimated from syllables.

import type { Language } from '../../shared/schemas/common';

export const VISEMES = ['X', 'MBP', 'A', 'E', 'I', 'O', 'U', 'FV', 'L', 'S', 'K'] as const;
export type Viseme = (typeof VISEMES)[number];

export interface TimedViseme {
  viseme: Viseme;
  start: number;
  end: number;
}

interface Rule {
  match: string;
  viseme: Viseme;
}

// Longest graphemes first. French nasal vowels keep the mouth fairly open.
const RULES: Record<Language, Rule[]> = {
  fr: [
    { match: 'eau', viseme: 'O' },
    { match: 'ain', viseme: 'E' },
    { match: 'ein', viseme: 'E' },
    { match: 'oin', viseme: 'U' },
    { match: 'ou', viseme: 'U' },
    { match: 'oi', viseme: 'U' },
    { match: 'au', viseme: 'O' },
    { match: 'ai', viseme: 'E' },
    { match: 'ei', viseme: 'E' },
    { match: 'an', viseme: 'A' },
    { match: 'am', viseme: 'A' },
    { match: 'en', viseme: 'A' },
    { match: 'em', viseme: 'A' },
    { match: 'on', viseme: 'O' },
    { match: 'om', viseme: 'O' },
    { match: 'in', viseme: 'E' },
    { match: 'un', viseme: 'E' },
    { match: 'ch', viseme: 'S' },
    { match: 'gn', viseme: 'L' },
    { match: 'ph', viseme: 'FV' },
    { match: 'qu', viseme: 'K' },
  ],
  en: [
    { match: 'oo', viseme: 'U' },
    { match: 'ee', viseme: 'I' },
    { match: 'ea', viseme: 'I' },
    { match: 'ou', viseme: 'O' },
    { match: 'ow', viseme: 'O' },
    { match: 'th', viseme: 'L' },
    { match: 'sh', viseme: 'S' },
    { match: 'ch', viseme: 'S' },
    { match: 'ph', viseme: 'FV' },
    { match: 'qu', viseme: 'K' },
    { match: 'wh', viseme: 'U' },
  ],
};

const SINGLE: Record<string, Viseme> = {
  a: 'A',
  e: 'E',
  i: 'I',
  y: 'I',
  o: 'O',
  u: 'U',
  w: 'U',
  m: 'MBP',
  b: 'MBP',
  p: 'MBP',
  f: 'FV',
  v: 'FV',
  l: 'L',
  n: 'L',
  t: 'L',
  d: 'L',
  s: 'S',
  z: 'S',
  c: 'S',
  j: 'S',
  x: 'S',
  k: 'K',
  g: 'K',
  r: 'K',
  q: 'K',
  h: 'X',
};

const VOWELS = new Set<Viseme>(['A', 'E', 'I', 'O', 'U']);

export interface VisemeUnit {
  viseme: Viseme;
  /** Relative duration weight (vowels last longer). */
  weight: number;
  /** Number of characters of the normalized word this unit consumes. */
  length: number;
}

function plain(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** The mouth shapes of one word, in order. */
export function wordToVisemes(word: string, language: Language): VisemeUnit[] {
  const w = plain(word).replace(/[^a-z0-9]/g, '');
  const units: VisemeUnit[] = [];
  let i = 0;
  while (i < w.length) {
    const rule = RULES[language].find((r) => w.startsWith(r.match, i));
    if (rule) {
      units.push({ viseme: rule.viseme, weight: VOWELS.has(rule.viseme) ? 1.1 : 0.7, length: rule.match.length });
      i += rule.match.length;
      continue;
    }
    const ch = w[i] ?? '';
    if (/\d/.test(ch)) {
      units.push({ viseme: 'A', weight: 1, length: 1 }, { viseme: 'L', weight: 0.6, length: 0 });
      i++;
      continue;
    }
    // French: a final mute "e"/"s"/"t"/"x" is not pronounced — no mouth shape.
    const atEnd = i === w.length - 1;
    if (language === 'fr' && atEnd && /[estxd]/.test(ch) && units.length > 0) {
      i++;
      continue;
    }
    const viseme = SINGLE[ch] ?? 'X';
    units.push({ viseme, weight: VOWELS.has(viseme) ? 1 : 0.6, length: 1 });
    i++;
  }
  // Doubled consonants are one sound.
  return units.filter((u, k) => k === 0 || u.viseme !== units[k - 1]?.viseme || VOWELS.has(u.viseme));
}

/** Spreads a word's mouth shapes over its duration, proportionally to their weights. */
export function spreadVisemes(word: string, language: Language, start: number, end: number): TimedViseme[] {
  const units = wordToVisemes(word, language);
  if (units.length === 0 || end <= start) return [];
  const total = units.reduce((s, u) => s + u.weight, 0);
  const out: TimedViseme[] = [];
  let t = start;
  for (const u of units) {
    const d = ((end - start) * u.weight) / total;
    out.push({ viseme: u.viseme, start: t, end: t + d });
    t += d;
  }
  return out;
}

export interface CharTiming {
  char: string;
  start: number;
  end: number;
}

/**
 * Mouth shapes from a real voice's character alignment (ElevenLabs). Characters inside [audio tags] are skipped;
 * spaces and punctuation close the mouth only if the gap is long enough to be seen.
 */
export function visemesFromChars(chars: readonly CharTiming[], language: Language, offset = 0): TimedViseme[] {
  const out: TimedViseme[] = [];
  let inTag = false;
  let i = 0;
  while (i < chars.length) {
    const c = chars[i];
    if (!c) break;
    if (c.char === '[') inTag = true;
    if (inTag) {
      if (c.char === ']') inTag = false;
      i++;
      continue;
    }
    const lower = plain(c.char);
    if (!/[a-z0-9]/.test(lower)) {
      if (c.end - c.start > 0.09) out.push({ viseme: 'X', start: offset + c.start, end: offset + c.end });
      i++;
      continue;
    }
    // Try graphemes over the next characters.
    let consumed = 1;
    let viseme: Viseme = SINGLE[lower] ?? 'X';
    for (const rule of RULES[language]) {
      const slice = chars
        .slice(i, i + rule.match.length)
        .map((x) => plain(x.char))
        .join('');
      if (slice === rule.match) {
        viseme = rule.viseme;
        consumed = rule.match.length;
        break;
      }
    }
    const last = chars[i + consumed - 1] ?? c;
    out.push({ viseme, start: offset + c.start, end: offset + last.end });
    i += consumed;
  }
  return mergeVisemes(out);
}

/** Merges neighbours with the same shape and absorbs shapes too short to be seen (< 40 ms) into the previous one. */
export function mergeVisemes(list: readonly TimedViseme[], minDuration = 0.04): TimedViseme[] {
  const out: TimedViseme[] = [];
  for (const v of list) {
    const prev = out[out.length - 1];
    if (prev && (prev.viseme === v.viseme || v.end - v.start < minDuration) && v.start - prev.end < 0.06) {
      prev.end = Math.max(prev.end, v.end);
      continue;
    }
    out.push({ ...v });
  }
  return out;
}
