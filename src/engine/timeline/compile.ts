// Compiles a video script into a timeline: the exact instant of every line, word, mouth shape, cut, punch, emoji and
// overlay item. Pure and deterministic: the same script (and voice) always gives the same timeline.

import type { Video } from '../../shared/schemas/video';
import { hashString } from '../core/math';
import { inferEmotion, inferEmphasis, inferGesture, inferShot } from './director';
import {
  defaultPauseAfter,
  innerPause,
  normalize,
  paginate,
  SYLLABLES_PER_SECOND,
  syllables,
  type Token,
  tokenize,
} from './text';
import type { CaptionPage, EmojiPop, Punch, Shake, TimedLine, TimedWord, Timeline, VoiceLineTiming } from './types';
import { type CharTiming, mergeVisemes, spreadVisemes, type TimedViseme, visemesFromChars } from './visemes';

export interface CompileOptions {
  /** Real voice per line id (from the voice step). Lines without one get estimated timings. */
  voice?: Record<string, VoiceLineTiming>;
  loudness?: { fps: number; values: number[] };
}

/** Pause before the first word: the first frame is already moving, but words start almost at once. */
const LEAD_IN = 0.12;
/** What stays on screen after the last word (short: the end loops back to the start). */
const TAIL = 0.45;
const PAGE_HOLD_GAP = 0.45;
const PUNCH_AMOUNT = 0.075;

interface WordTime {
  start: number;
  end: number;
}

/** Estimated word times for a line without a real voice, starting at `t0`. */
function estimateWords(tokens: readonly Token[], video: Video, t0: number): WordTime[] {
  const rate = SYLLABLES_PER_SECOND[video.language] * (video.voice?.speed ?? 1.05);
  const out: WordTime[] = [];
  let t = t0;
  for (const tok of tokens) {
    const d = Math.max(0.12, syllables(tok.display, video.language) / rate);
    out.push({ start: t, end: t + d });
    t += d + innerPause(tok.display) + 0.02;
  }
  return out;
}

/** Word times from a real voice's character alignment; unmatched words (numbers said as words…) are interpolated. */
export function alignWords(tokens: readonly Token[], chars: readonly CharTiming[], offset: number): WordTime[] {
  const letters: Array<{ c: string; start: number; end: number }> = [];
  let inTag = false;
  for (const ch of chars) {
    if (ch.char === '[') inTag = true;
    if (!inTag) {
      const n = normalize(ch.char);
      for (const c of n) letters.push({ c, start: ch.start, end: ch.end });
    }
    if (ch.char === ']') inTag = false;
  }
  const result: Array<WordTime | null> = [];
  let cursor = 0;
  for (const tok of tokens) {
    const target = tok.norm;
    let best = -1;
    let bestScore = 0;
    for (let p = cursor; p < Math.min(letters.length, cursor + 48); p++) {
      let score = 0;
      for (let k = 0; k < Math.min(target.length, 6); k++) if (letters[p + k]?.c === target[k]) score++;
      if (score > bestScore) {
        best = p;
        bestScore = score;
        if (score === Math.min(target.length, 6)) break;
      }
    }
    const first = letters[best];
    const last = letters[Math.min(best + target.length - 1, letters.length - 1)];
    if (best >= 0 && first && last && bestScore >= Math.min(2, target.length)) {
      result.push({ start: offset + first.start, end: offset + last.end });
      cursor = best + target.length;
    } else {
      result.push(null);
    }
  }
  // Interpolate the words that could not be matched between their known neighbours.
  const lastLetter = letters[letters.length - 1];
  const lineStart = offset + (letters[0]?.start ?? 0);
  const lineEnd = offset + (lastLetter?.end ?? 0.5);
  const filled: WordTime[] = [];
  for (let i = 0; i < result.length; i++) {
    const r = result[i];
    if (r) {
      filled.push(r);
      continue;
    }
    const prevEnd = filled[i - 1]?.end ?? lineStart;
    let j = i + 1;
    while (j < result.length && !result[j]) j++;
    const nextStart = result[j]?.start ?? lineEnd;
    const span = (nextStart - prevEnd) / (j - i);
    filled.push({ start: prevEnd + span * 0.05, end: prevEnd + span * 0.95 });
  }
  return filled;
}

export function compile(video: Video, options: CompileOptions = {}): Timeline {
  const seed = hashString(video.id);
  const lines: TimedLine[] = [];
  const words: TimedWord[] = [];
  const pages: CaptionPage[] = [];
  const visemes: TimedViseme[] = [];
  const punches: Punch[] = [];
  const shakes: Shake[] = [];
  const emojis: EmojiPop[] = [];
  const audio: Timeline['audio'] = [];
  let cursor = LEAD_IN;
  let voicedLines = 0;

  video.lines.forEach((line, index) => {
    const tokens = tokenize(line.text);
    const previous = lines[index - 1];
    const emotion = line.emotion ?? inferEmotion(line, index, previous?.emotion, video.language);
    const isLast = index === video.lines.length - 1;
    const auto = inferGesture(line, tokens, previous?.gesture, video.language, isLast);
    const gesture = line.gesture ?? auto.gesture;
    const count = gesture === 'count' ? auto.count || 3 : 0;
    const shot = line.shot ?? inferShot(index, previous?.shot, line, seed);
    const emphasized = new Set(inferEmphasis(line, tokens, video.language));
    const pauseAfter = line.pauseAfter ?? defaultPauseAfter(line.text);

    // Word times: from the real voice when there is one, otherwise estimated.
    const voice = options.voice?.[line.id];
    let times: WordTime[];
    let lineVisemes: TimedViseme[];
    let speechEnd: number;
    if (voice && voice.chars.length > 0) {
      voicedLines++;
      times = alignWords(tokens, voice.chars, cursor);
      lineVisemes = visemesFromChars(voice.chars, video.language, cursor);
      const lastChar = [...voice.chars].reverse().find((c) => /\S/.test(c.char) && c.char !== ']');
      speechEnd = cursor + (lastChar?.end ?? voice.duration);
      if (voice.file) audio.push({ lineId: line.id, start: cursor, file: voice.file });
    } else {
      times = estimateWords(tokens, video, cursor);
      lineVisemes = tokens.flatMap((tok, k) => {
        const w = times[k];
        return w ? spreadVisemes(tok.display, video.language, w.start, w.end) : [];
      });
      speechEnd = times[times.length - 1]?.end ?? cursor + 0.5;
    }

    const firstWord = words.length;
    tokens.forEach((tok, k) => {
      const w = times[k] ?? { start: cursor, end: cursor + 0.2 };
      words.push({
        index: words.length,
        line: index,
        display: tok.display,
        norm: tok.norm,
        start: w.start,
        end: w.end,
        emphasis: emphasized.has(k),
      });
    });
    const lastWord = words.length - 1;
    const speechStart = words[firstWord]?.start ?? cursor;
    const next = Math.max(speechEnd + pauseAfter, speechStart + 0.6);

    // Caption pages of this line.
    const linePages = paginate(tokens, video.language, {
      maxWords: video.captions.maxWords,
      maxChars: video.captions.maxWords * 7,
    });
    for (const ids of linePages) {
      const global = ids.map((i) => firstWord + i);
      const first = words[global[0] ?? firstWord];
      const last = words[global[global.length - 1] ?? lastWord];
      if (first && last) pages.push({ words: global, start: first.start - 0.03, end: last.end });
    }

    // Punches (zoom on the emphasized word) and shakes (shock).
    for (let k = firstWord; k <= lastWord; k++) {
      const w = words[k];
      if (w?.emphasis) punches.push({ start: w.start - 0.03, end: w.end + 0.22, amount: PUNCH_AMOUNT });
    }
    if (emotion === 'shocked' || emotion === 'angry' || line.effects?.includes('shock-lines')) {
      const hit = words.slice(firstWord, lastWord + 1).find((w) => w.emphasis) ?? words[firstWord];
      if (hit) shakes.push({ at: hit.start, strength: emotion === 'angry' ? 0.8 : 1 });
    }

    // Emojis pop on their word.
    for (const e of line.emojis ?? []) {
      const target = normalize(e.at);
      const w = words.slice(firstWord, lastWord + 1).find((x) => x.norm === target || x.norm.startsWith(target));
      emojis.push({ at: w?.start ?? speechStart, emoji: e.emoji, line: index });
    }

    // Overlay items (list rows, chat messages) appear on their cue word, or spread across the line.
    const overlayReveals: number[] = [];
    const overlay = line.overlay;
    if (overlay && (overlay.kind === 'list' || overlay.kind === 'chat')) {
      const items = overlay.kind === 'list' ? overlay.items : overlay.messages;
      items.forEach((item, k) => {
        const cue = item.at ? normalize(item.at) : '';
        const w = cue
          ? words.slice(firstWord, lastWord + 1).find((x) => x.norm === cue || x.norm.startsWith(cue))
          : undefined;
        overlayReveals.push(
          w ? w.start : speechStart + ((speechEnd - speechStart) * 0.85 * k) / Math.max(1, items.length),
        );
      });
    }

    lines.push({
      index,
      id: line.id,
      text: line.text,
      start: speechStart,
      end: speechEnd,
      next,
      emotion,
      gesture,
      count,
      ...(line.action ? { action: line.action } : {}),
      shot,
      ...(overlay ? { overlay } : {}),
      overlayReveals,
      effects: line.effects ?? [],
      firstWord,
      lastWord,
      question: /\?["”»)]?\s*$/.test(line.text),
      exclaim: /!["”»)]?\s*$/.test(line.text),
    });
    visemes.push(...lineVisemes);
    cursor = next;
  });

  // A page stays up until the next one if the gap is short (no flicker between pages of the same breath).
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const next = pages[i + 1];
    if (page && next && next.start - page.end < PAGE_HOLD_GAP) page.end = next.start;
    else if (page) page.end += 0.25;
  }

  const lastLine = lines[lines.length - 1];
  const duration = (lastLine?.next ?? cursor) + TAIL;
  const hook = video.hook
    ? { text: video.hook.text, until: Math.max(video.hook.until, Math.min(lines[0]?.next ?? 0, 4)) }
    : undefined;

  return {
    duration,
    language: video.language,
    seed,
    lines,
    words,
    pages,
    visemes: mergeVisemes(visemes),
    punches,
    shakes,
    emojis,
    ...(hook ? { hook } : {}),
    palette: video.palette,
    captions: video.captions,
    background: video.background,
    ...(options.loudness ? { loudness: options.loudness } : {}),
    audio,
    voiced: video.lines.length > 0 && voicedLines === video.lines.length,
  };
}

/** The line being said (or the last one said) at time t. */
export function lineAt(timeline: Timeline, t: number): number {
  let found = 0;
  for (const line of timeline.lines) {
    if (t >= line.start - 0.12) found = line.index;
    else break;
  }
  return found;
}
