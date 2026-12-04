// Words, caption pages and speaking-rate estimates. French rules come from the previous engine (validated on real
// videos): a line never ends on an article, a preposition or a pronoun — it stays with the word it introduces.

import type { Language } from '../../shared/schemas/common';

export interface Token {
  /** The word as displayed (punctuation attached). */
  display: string;
  /** Lowercase, no accents, letters and digits only: used to match cues and emphasis. */
  norm: string;
  /** Index range of the word in the line text. */
  start: number;
  end: number;
}

const WEAK_ENDINGS: Record<Language, ReadonlySet<string>> = {
  fr: new Set([
    'le',
    'la',
    'les',
    'l',
    'un',
    'une',
    'de',
    'des',
    'du',
    'd',
    'a',
    'au',
    'aux',
    'ne',
    'n',
    'mon',
    'ton',
    'son',
    'ma',
    'ta',
    'sa',
    'mes',
    'tes',
    'ses',
    'ce',
    'cet',
    'cette',
    'ces',
    'qu',
    'que',
    'qui',
    'et',
    'en',
    'y',
    'je',
    'j',
    'tu',
    'il',
    'elle',
    'on',
    'nous',
    'vous',
    'ils',
    'elles',
    'se',
    's',
    'te',
    't',
    'me',
    'm',
    'lui',
    'plus',
    'tres',
    'si',
    'pas',
    'notre',
    'votre',
    'leur',
    'par',
    'pour',
    'sur',
    'sans',
    'dans',
    'avec',
    'chez',
    'est',
    'c',
    'ou',
    'mais',
  ]),
  en: new Set([
    'the',
    'a',
    'an',
    'of',
    'to',
    'in',
    'on',
    'at',
    'for',
    'with',
    'by',
    'from',
    'and',
    'or',
    'but',
    'my',
    'your',
    'his',
    'her',
    'its',
    'our',
    'their',
    'this',
    'that',
    'these',
    'those',
    'i',
    'you',
    'he',
    'she',
    'we',
    'they',
    'is',
    'are',
    'was',
    'not',
    'no',
    'so',
    'very',
    'more',
    'most',
    'just',
    'than',
    'as',
    'if',
  ]),
};

export function normalize(word: string): string {
  return word
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Splits a line into words, keeping punctuation glued to its word ("loin” ?" stays one token). */
/** Opening punctuation belongs to the word after it (French « vu », “quote”, (aside)). */
const OPENING = /^[«“‘([¿¡]+$/;

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const re = /\S+/g;
  let pending: { display: string; start: number } | undefined;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let display = m[0];
    let start = m.index;
    const norm = normalize(display);
    if (!norm && OPENING.test(display)) {
      pending = pending ? { display: `${pending.display} ${display}`, start: pending.start } : { display, start };
      continue;
    }
    if (pending) {
      display = `${pending.display} ${display}`;
      start = pending.start;
      pending = undefined;
    }
    // Pure punctuation (an isolated "?", "»" or "—") joins the previous word.
    if (!norm && tokens.length > 0) {
      const prev = tokens[tokens.length - 1];
      if (prev) {
        prev.display = `${prev.display} ${display}`;
        prev.end = m.index + m[0].length;
      }
      continue;
    }
    tokens.push({ display, norm, start, end: m.index + m[0].length });
  }
  const last = tokens[tokens.length - 1];
  if (pending && last) last.display = `${last.display} ${pending.display}`;
  return tokens;
}

/** The last letters before a quote mark or apostrophe count too: "l'" and "qu'" are weak endings. */
function weakKey(display: string): string {
  const parts = display.split(/['’]/);
  return normalize(parts.length > 1 ? `${parts[parts.length - 2] ?? ''}` : display);
}

export function isWeakEnding(display: string, language: Language): boolean {
  if (/[.,!?…:;»”"]$/.test(display)) return false;
  if (/['’]$/.test(display)) return true;
  return WEAK_ENDINGS[language].has(weakKey(display)) || WEAK_ENDINGS[language].has(normalize(display));
}

const SENTENCE_END = /[.!?…:;]["”»)]?$/;
const CLAUSE_END = /[,—–]["”»)]?$/;

export interface PageRule {
  maxWords: number;
  maxChars: number;
}

/**
 * Groups word indexes into caption pages: break after sentence punctuation, after a comma once a page has 2 words,
 * at most `maxWords` words / `maxChars` characters, and never end a page on a weak word.
 */
export function paginate(tokens: readonly Token[], language: Language, rule: PageRule): number[][] {
  const pages: number[][] = [];
  let current: number[] = [];
  const length = (ids: number[]): number => ids.reduce((n, i) => n + (tokens[i]?.display.length ?? 0) + 1, -1);

  const flush = (): void => {
    if (current.length) pages.push(current);
    current = [];
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token) continue;
    const next = [...current, i];
    const tooLong = current.length > 0 && (next.length > rule.maxWords || length(next) > rule.maxChars);
    if (tooLong) {
      // Never leave a weak word at the end of the page: carry it over with the word it introduces.
      const carried: number[] = [];
      while (current.length > 1) {
        const last = current[current.length - 1];
        if (last === undefined || !isWeakEnding(tokens[last]?.display ?? '', language)) break;
        carried.unshift(last);
        current.pop();
      }
      flush();
      current = [...carried];
    }
    current.push(i);
    if (SENTENCE_END.test(token.display) || (CLAUSE_END.test(token.display) && current.length >= 2)) flush();
  }
  flush();
  return pages;
}

/** Approximate syllable count (vowel groups), good enough for timing estimates in French and English. */
export function syllables(word: string, language: Language): number {
  const w = normalize(word);
  if (!w) return 0;
  if (/^\d+$/.test(w)) return Math.max(1, w.length * 1.5);
  const groups = w.match(language === 'fr' ? /[aeiouy]+/g : /[aeiouy]+/g)?.length ?? 1;
  // French: a final mute "e" / "es" / "ent" is usually not pronounced.
  const mute = language === 'fr' && groups > 1 && /(?:[^aeiouy]e|[^aeiouy]es|[^aeiouy]ent)$/.test(w) ? 1 : 0;
  // English: a final silent "e".
  const silent = language === 'en' && groups > 1 && /[^aeiouy]e$/.test(w) ? 1 : 0;
  return Math.max(1, groups - mute - silent);
}

/** Speaking rate of an energetic short-video voice (syllables per second). */
export const SYLLABLES_PER_SECOND: Record<Language, number> = { fr: 5.6, en: 4.6 };

/** Pause inside a line after a punctuation mark (seconds). */
export function innerPause(display: string): number {
  if (/[.!?…]["”»)]?$/.test(display)) return 0.28;
  if (/[:;]["”»)]?$/.test(display)) return 0.22;
  if (/[,—–]["”»)]?$/.test(display)) return 0.16;
  return 0;
}

/** Silence after a whole line when the script does not say (seconds). */
export function defaultPauseAfter(text: string): number {
  const t = text.trim();
  if (/\?["”»)]?$/.test(t)) return 0.32;
  if (/[!…]["”»)]?$/.test(t)) return 0.26;
  if (/\.["”»)]?$/.test(t)) return 0.2;
  return 0.12;
}
