import type { Language } from '../../shared/schemas/common';
import type { Effect, Emotion, FaceAction, Gesture, Overlay, Shot, Video } from '../../shared/schemas/video';
import type { CharTiming, TimedViseme } from './visemes';

export interface TimedWord {
  index: number;
  line: number;
  display: string;
  norm: string;
  start: number;
  end: number;
  emphasis: boolean;
}

export interface CaptionPage {
  words: number[];
  start: number;
  end: number;
}

export interface TimedLine {
  index: number;
  id: string;
  text: string;
  /** When the voice starts / stops saying this line. */
  start: number;
  end: number;
  /** When the next line starts (end + silence). */
  next: number;
  emotion: Emotion;
  gesture: Gesture;
  /** For "count": how many fingers. */
  count: number;
  action?: FaceAction;
  shot: Shot;
  overlay?: Overlay;
  /** When each item of a list / chat overlay appears. */
  overlayReveals: number[];
  effects: Effect[];
  firstWord: number;
  lastWord: number;
  question: boolean;
  exclaim: boolean;
}

export interface Punch {
  start: number;
  end: number;
  amount: number;
}

export interface Shake {
  at: number;
  strength: number;
}

export interface EmojiPop {
  at: number;
  emoji: string;
  line: number;
}

/** A real voice for one line: its audio clip and character alignment (times relative to the clip). */
export interface VoiceLineTiming {
  lineId: string;
  duration: number;
  chars: CharTiming[];
  /** URL or path of the clip, for the live preview. */
  file?: string;
}

export interface Timeline {
  duration: number;
  language: Language;
  seed: number;
  lines: TimedLine[];
  words: TimedWord[];
  pages: CaptionPage[];
  visemes: TimedViseme[];
  punches: Punch[];
  shakes: Shake[];
  emojis: EmojiPop[];
  hook?: { text: string; until: number };
  palette: Video['palette'];
  captions: Video['captions'];
  background: Video['background'];
  /** Loudness of the voice per frame (0..1), when a real voice exists: it drives how wide the mouth opens. */
  loudness?: { fps: number; values: number[] };
  /** Where each line's audio starts in the final mix (for the live preview). */
  audio: Array<{ lineId: string; start: number; file: string }>;
  /** True when every line has a real voice (otherwise times are estimated). */
  voiced: boolean;
}
