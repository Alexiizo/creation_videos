import { describe, expect, it } from 'vitest';
import { compile } from '../src/engine/timeline/compile';
import { inferShot } from '../src/engine/timeline/director';
import { type Line, Video, type VideoInput } from '../src/shared/schemas/video';

function video(lines: VideoInput['lines'], extra: Partial<VideoInput> = {}): Video {
  return Video.parse({ id: 'test', title: 'Test', mascot: 'nova', lines, ...extra });
}

const SAMPLE = video(
  [
    { id: 'l1', text: 'Laisser quelqu’un en vu, c’est pire que ne pas répondre.' },
    { id: 'l2', text: 'Trois raisons : on lit, on veut répondre, on oublie.', emojis: [{ at: 'oublie', emoji: '😬' }] },
    {
      id: 'l3',
      text: 'Alors, team vu ou team réponse ?',
      overlay: {
        kind: 'list',
        items: [
          { text: 'Team vu', at: 'vu' },
          { text: 'Team réponse', at: 'réponse' },
        ],
      },
    },
  ],
  { hook: { text: 'Le vu, c’est pire ?', until: 2.5 } },
);

describe('compile', () => {
  const timeline = compile(SAMPLE);

  it('is deterministic', () => {
    expect(compile(SAMPLE)).toEqual(timeline);
  });

  it('orders lines and words in time without overlap', () => {
    let cursor = 0;
    for (const line of timeline.lines) {
      expect(line.start).toBeGreaterThanOrEqual(cursor);
      expect(line.end).toBeGreaterThan(line.start);
      cursor = line.next;
    }
    for (let i = 1; i < timeline.words.length; i++) {
      expect(timeline.words[i]?.start).toBeGreaterThanOrEqual(timeline.words[i - 1]?.start ?? 0);
    }
    expect(timeline.duration).toBeGreaterThanOrEqual(cursor);
  });

  it('shows every word in exactly one caption page', () => {
    expect(timeline.pages.flatMap((p) => p.words)).toEqual(timeline.words.map((w) => w.index));
  });

  it('pops emojis and reveals list items on their cue words', () => {
    const cue = timeline.words.find((w) => w.norm === 'oublie');
    expect(timeline.emojis[0]?.at).toBeCloseTo(cue?.start ?? -1, 5);
    const reveals = timeline.lines[2]?.overlayReveals ?? [];
    expect(reveals).toHaveLength(2);
    expect(reveals[1] ?? 0).toBeGreaterThan(reveals[0] ?? 0);
  });

  it('keeps the written hook at least until its time', () => {
    expect(timeline.hook?.until).toBeGreaterThanOrEqual(2.5);
  });
});

describe('inferShot', () => {
  it('opens close and never repeats the previous shot', () => {
    const line: Line = { id: 'x', text: 'Bonjour.' };
    expect(inferShot(0, undefined, line, 1)).toBe('close');
    for (const previous of ['wide', 'medium', 'close', 'extreme'] as const) {
      for (let seed = 0; seed < 20; seed++) expect(inferShot(3, previous, line, seed)).not.toBe(previous);
    }
  });
});
