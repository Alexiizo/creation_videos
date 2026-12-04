// The automatic director: fills in what the script leaves open (emotion, gesture, shot, emphasis), deterministically.
// Claude writes the important choices; the director makes sure nothing is ever static or monotonous:
// every line is a cut (jump-cut rhythm), the face changes with the words, the hands come in on the right words.

import type { Language } from '../../shared/schemas/common';
import type { Emotion, Gesture, Line, Shot } from '../../shared/schemas/video';
import { hashString, prng } from '../core/math';
import { isWeakEnding, normalize, type Token } from './text';

const NEGATIVE: Record<Language, RegExp> = {
  fr: /\b(jamais|rien|pire|nul|nulle|horrible|galere|perdu|perdre|stress|rate|ment|mensonge|arnaque|probleme|faux|fausse|erreur|sabote|deteste|honte|marre|epuise|fatigue|bloque|piege|danger|catastrophe)\b/,
  en: /\b(never|nothing|worst|hate|lie|lies|lying|problem|wrong|mistake|scam|stuck|tired|broke|fail|failing|trap|danger|awful|terrible)\b/,
};
const POSITIVE: Record<Language, RegExp> = {
  fr: /\b(enfin|genial|parfait|simple|facile|gagne|gagner|libre|adore|incroyable|magique|top|bravo|reussi|reussir|meilleur|gratuit|rapide)\b/,
  en: /\b(finally|great|perfect|simple|easy|win|free|love|amazing|magic|best|fast|success)\b/,
};
const CALL_TO_ACTION: Record<Language, RegExp> = {
  fr: /(lien en bio|lien dans la bio|teste|essaie|essayez|testez|telecharge|inscris|rejoins|clique)/,
  en: /(link in bio|try it|download|sign up|join|click)/,
};
const YOU: Record<Language, RegExp> = {
  fr: /^(tu|toi|t|ton|ta|tes|vous|votre)$/,
  en: /^(you|your|yours)$/,
};
const NUMBER_WORDS: Record<Language, Record<string, number>> = {
  fr: { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5 },
  en: { one: 1, two: 2, three: 3, four: 4, five: 5 },
};
const STRONG_WORDS: Record<Language, RegExp> = {
  fr: /^(jamais|rien|tout|personne|toujours|vraiment|enorme|gratuit|zero|aucun|aucune|stop|non|oui)$/,
  en: /^(never|nothing|everything|nobody|always|really|huge|free|zero|none|stop|no|yes)$/,
};

/** Emotion inferred from the words when the script gives none. Varied but stable for the same text. */
export function inferEmotion(line: Line, index: number, previous: Emotion | undefined, language: Language): Emotion {
  const t = line.text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const rnd = prng(hashString(`${line.id}:${line.text}`));
  if (CALL_TO_ACTION[language].test(t)) return 'excited';
  const negative = NEGATIVE[language].test(t);
  const positive = POSITIVE[language].test(t);
  if (/\?/.test(t)) return negative ? 'skeptical' : rnd() < 0.5 ? 'confused' : 'thinking';
  if (/!/.test(t)) return negative ? (index === 0 ? 'shocked' : 'annoyed') : positive ? 'excited' : 'determined';
  if (negative) return rnd() < 0.5 ? 'annoyed' : 'deadpan';
  if (positive) return rnd() < 0.5 ? 'happy' : 'proud';
  if (index === 0) return 'smug';
  // Keep a little continuity, but never three neutral lines in a row.
  const calm: Emotion[] = ['neutral', 'determined', 'smug', 'happy'];
  if (previous && rnd() < 0.35 && previous !== 'neutral') return previous;
  return calm[Math.floor(rnd() * calm.length)] ?? 'neutral';
}

export interface GestureChoice {
  gesture: Gesture;
  count: number;
}

/** Hands come in on the words that call for them; never the same gesture twice in a row. */
export function inferGesture(
  line: Line,
  tokens: readonly Token[],
  previous: Gesture | undefined,
  language: Language,
  isLast: boolean,
): GestureChoice {
  const t = line.text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const pick = (g: Gesture, count = 0): GestureChoice => ({
    gesture: g === previous && g !== 'none' ? 'none' : g,
    count,
  });
  if (CALL_TO_ACTION[language].test(t) || isLast) return pick('point-up');
  for (const token of tokens) {
    const n = /^\d$/.test(token.norm) ? Number(token.norm) : NUMBER_WORDS[language][token.norm];
    if (n && n >= 1 && n <= 5 && tokens.length > 2) return pick('count', n);
  }
  const firstWords = tokens.slice(0, 3).map((x) => x.norm);
  if (firstWords.some((w) => YOU[language].test(w))) return pick('point-camera');
  if (/\?/.test(t)) return pick(previous === 'shrug' ? 'thinking' : 'shrug');
  return { gesture: 'none', count: 0 };
}

const SHOT_CYCLE: Shot[] = ['medium', 'close', 'medium', 'wide', 'close', 'medium', 'extreme', 'medium'];

/** Every line is a cut: the framing always changes from one line to the next (the jump-cut rhythm of short videos). */
export function inferShot(index: number, previous: Shot | undefined, line: Line, seed: number): Shot {
  if (index === 0) return 'close';
  const rnd = prng(seed + index * 7919);
  const punchline = /!/.test(line.text) && (line.text.length < 40 || (line.emphasis?.length ?? 0) > 0);
  let shot: Shot =
    punchline && rnd() < 0.6
      ? 'extreme'
      : (SHOT_CYCLE[(index + Math.floor(rnd() * 3)) % SHOT_CYCLE.length] ?? 'medium');
  if (shot === previous) shot = previous === 'medium' ? 'close' : 'medium';
  return shot;
}

/** At most one automatic emphasis per line: a number, a strong word, or the last content word of an exclamation. */
export function inferEmphasis(line: Line, tokens: readonly Token[], language: Language): number[] {
  if (line.emphasis && line.emphasis.length > 0) {
    const wanted = line.emphasis.map(normalize);
    return tokens.flatMap((tok, i) => (wanted.includes(tok.norm) ? [i] : []));
  }
  if (tokens.length < 3) return [];
  const strong = tokens.findIndex((tok) => /^\d+$/.test(tok.norm) || STRONG_WORDS[language].test(tok.norm));
  if (strong >= 0) return [strong];
  if (/!/.test(line.text)) {
    for (let i = tokens.length - 1; i >= 0; i--) {
      const tok = tokens[i];
      if (tok && tok.norm.length > 3 && !isWeakEnding(tok.display.replace(/[!?.,…]+$/, ''), language)) return [i];
    }
  }
  return [];
}
