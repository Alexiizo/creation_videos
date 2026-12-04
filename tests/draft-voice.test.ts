import { describe, expect, it } from 'vitest';
import type { VoiceLineTiming } from '../src/engine/timeline/types';
import { draftTimings } from '../src/shared/draft-voice';
import { Video } from '../src/shared/schemas/video';

const saved = Video.parse({
  id: 'v',
  title: 'V',
  mascot: 'nova',
  lines: [
    { id: 'l1', text: 'Bonjour à tous.' },
    { id: 'l2', text: 'Deuxième phrase.' },
  ],
});

const timing = (lineId: string): VoiceLineTiming => ({ lineId, duration: 1, chars: [], file: `${lineId}.mp3` });
const timings = { l1: timing('l1'), l2: timing('l2') };

describe('draftTimings', () => {
  it('keeps every clip while nothing spoken changed', () => {
    const draft = { ...saved, lines: saved.lines.map((l) => ({ ...l, emotion: 'happy' as const })) };
    expect(Object.keys(draftTimings(saved, draft, timings))).toEqual(['l1', 'l2']);
  });

  it('drops the clip of a line whose words changed', () => {
    const draft = { ...saved, lines: saved.lines.map((l) => (l.id === 'l2' ? { ...l, text: 'Autre phrase.' } : l)) };
    expect(Object.keys(draftTimings(saved, draft, timings))).toEqual(['l1']);
  });

  it('a speech override counts as the spoken words', () => {
    const draft = {
      ...saved,
      lines: saved.lines.map((l) => (l.id === 'l1' ? { ...l, speech: '[excited] Bonjour !' } : l)),
    };
    expect(Object.keys(draftTimings(saved, draft, timings))).toEqual(['l2']);
  });

  it('drops everything when the voice itself changed', () => {
    expect(draftTimings(saved, { ...saved, voice: { speed: 1.1 } }, timings)).toEqual({});
    expect(draftTimings(saved, { ...saved, mascot: 'autre' }, timings)).toEqual({});
  });

  it('ignores clips of removed lines', () => {
    const draft = { ...saved, lines: [saved.lines[0] ?? { id: 'l1', text: 'x' }] };
    expect(Object.keys(draftTimings(saved, draft, timings))).toEqual(['l1']);
  });
});
