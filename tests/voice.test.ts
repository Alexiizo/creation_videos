import { describe, expect, it } from 'vitest';
import { clipHash, resolveVoice } from '../src/server/voice/clips';
import { Mascot } from '../src/shared/schemas/mascot';
import { Video } from '../src/shared/schemas/video';

const mascot = Mascot.parse({
  id: 'nova',
  name: 'Nova',
  look: { skin: '#f4c7a1' },
  voice: { voiceId: 'abc', speed: 1.1 },
});
const video = Video.parse({
  id: 'v',
  title: 'V',
  mascot: 'nova',
  lines: [{ id: 'l1', text: 'Salut.' }],
  voice: { style: 0.6 },
});

describe('voice', () => {
  it('takes the mascot voice and lets the video override some settings', () => {
    const voice = resolveVoice(video, mascot);
    expect(voice).toMatchObject({ voiceId: 'abc', speed: 1.1, style: 0.6 });
  });

  it('changes the clip hash when the words or the voice change, so a stale clip is never used', () => {
    const voice = resolveVoice(video, mascot);
    const line = { id: 'l1', text: 'Salut.' };
    expect(clipHash(line, voice)).toBe(clipHash({ ...line }, voice));
    expect(clipHash({ ...line, text: 'Salut !' }, voice)).not.toBe(clipHash(line, voice));
    expect(clipHash({ ...line, speech: '[sarcastic] Salut.' }, voice)).not.toBe(clipHash(line, voice));
    expect(clipHash(line, { ...voice, speed: 1 })).not.toBe(clipHash(line, voice));
  });
});
