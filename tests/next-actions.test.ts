import { describe, expect, it } from 'vitest';
import type { FileRef, HealthCheck, MascotSummary, VideoSummary } from '../src/shared/api';
import { type AtelierState, nextActions } from '../src/shared/next-actions';
import { Job, type JobParams } from '../src/shared/schemas/job';
import { Mascot } from '../src/shared/schemas/mascot';
import { videoStage } from '../src/shared/video-stage';

const EARLY = '2026-12-01T10:00:00.000Z';
const LATE = '2026-12-02T10:00:00.000Z';

const file = (updatedAt: string): FileRef => ({ url: '/workspace/x', updatedAt, bytes: 1 });

function mascot(voiceId = 'voice-1'): MascotSummary {
  const parsed = Mascot.parse({ id: 'nova', name: 'Nova', look: { skin: '#f4c7a1' }, voice: { voiceId } });
  return { id: 'nova', name: 'Nova', mascot: parsed, sheets: {} };
}

function video(changes: Partial<VideoSummary> = {}): VideoSummary {
  return {
    id: 'vu',
    title: 'Le vu',
    mascot: 'nova',
    lines: 9,
    status: 'draft',
    voiceMissing: 0,
    files: {},
    updatedAt: EARLY,
    ...changes,
  };
}

const keyOk: HealthCheck = { id: 'elevenlabs', label: 'Clé ElevenLabs', status: 'ok', detail: 'présente' };

function state(changes: Partial<AtelierState> = {}): AtelierState {
  return { checks: [keyOk], mascots: [mascot()], videos: [], jobs: [], ...changes };
}

function job(params: JobParams, status: Job['status']): Job {
  return Job.parse({
    version: 1,
    id: '20261204-104512-voice-a3f9',
    title: 'Voix',
    params,
    status,
    createdAt: EARLY,
    updatedAt: EARLY,
    steps: [],
    outputs: [],
  });
}

const ids = (s: AtelierState) => nextActions(s).map((a) => a.id);

describe('videoStage', () => {
  it('follows the way to publication', () => {
    expect(videoStage(video({ error: 'invalide' }))).toBe('broken');
    expect(videoStage(video({ voiceMissing: 2 }))).toBe('voice');
    expect(videoStage(video())).toBe('render');
    expect(videoStage(video({ files: { mp4: file(EARLY) }, updatedAt: LATE }))).toBe('render');
    expect(videoStage(video({ files: { mp4: file(LATE) } }))).toBe('ready');
    expect(videoStage(video({ status: 'published' }))).toBe('published');
  });
});

describe('nextActions', () => {
  it('asks for a first video when there is none', () => {
    expect(ids(state())).toEqual(['video:first']);
  });

  it('puts what blocks first: a broken tool, then a missing mascot', () => {
    const chromium: HealthCheck = {
      id: 'chromium',
      label: 'Chromium',
      status: 'error',
      detail: 'absent',
      fix: 'npm run setup',
    };
    const actions = nextActions(
      state({ checks: [chromium, keyOk], mascots: [], videos: [video({ voiceMissing: 1 })] }),
    );
    expect(actions.map((a) => a.id)).toEqual(['health:chromium', 'mascot:none', 'video:vu:voice']);
    expect(actions[0]?.detail).toBe('npm run setup');
  });

  it('asks for the ElevenLabs key before the voice, once for all videos', () => {
    const noKey: HealthCheck = { ...keyOk, status: 'warn', detail: 'absente' };
    const videos = [video({ voiceMissing: 3 }), video({ id: 'autre', title: 'Autre', voiceMissing: 1 })];
    const actions = nextActions(state({ checks: [noKey], videos }));
    expect(actions.map((a) => a.id)).toEqual(['health:elevenlabs']);
    expect(actions[0]?.detail).toContain('Le vu');
  });

  it('asks to choose the mascot’s voice when it has none', () => {
    const actions = nextActions(state({ mascots: [mascot('')], videos: [video({ voiceMissing: 2 })] }));
    expect(actions.map((a) => a.id)).toEqual(['mascot:nova:voice']);
    expect(actions[0]?.target).toEqual({ module: 'mascottes', id: 'nova' });
  });

  it('gives each video its next step, and nothing while its job is running', () => {
    expect(ids(state({ videos: [video({ voiceMissing: 2 })] }))).toEqual(['video:vu:voice']);
    expect(ids(state({ videos: [video()] }))).toEqual(['video:vu:render']);
    expect(ids(state({ videos: [video({ files: { mp4: file(LATE) } })] }))).toEqual(['video:vu:publish']);
    expect(ids(state({ videos: [video({ status: 'published' })] }))).toEqual([]);
    const rendering = job({ kind: 'video', video: 'vu' }, 'running');
    expect(ids(state({ videos: [video()], jobs: [rendering] }))).toEqual([]);
    const done = job({ kind: 'video', video: 'vu' }, 'done');
    expect(ids(state({ videos: [video()], jobs: [done] }))).toEqual(['video:vu:render']);
  });

  it('asks to repair a broken file, before anything else to do', () => {
    const videos = [video({ id: 'ok', voiceMissing: 1 }), video({ id: 'casse', error: 'lines : requis' })];
    expect(ids(state({ videos }))).toEqual(['video:casse:broken', 'video:ok:voice']);
  });
});
