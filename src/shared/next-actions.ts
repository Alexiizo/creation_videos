// What Alexis should do next, from the state of the Atelier: what blocks first (the tool, the mascots, a broken
// file), then each video's next step towards publication, in the order they were last worked on. A pure function:
// the Pilotage shows it, the tests pin it down.

import type { HealthCheck, MascotSummary, VideoSummary } from './api';
import { plural } from './format';
import { ACTIVE_STATUSES, type Job } from './schemas/job';
import type { Module } from './schemas/session';
import { videoStage } from './video-stage';

export type ActionWeight = 'blocker' | 'todo';

export interface NextAction {
  /** Stable: the same need always has the same id (two videos waiting for the key give one action). */
  id: string;
  weight: ActionWeight;
  title: string;
  detail: string;
  /** Where to go to do it. */
  target: { module: Module; id?: string };
}

export interface AtelierState {
  checks: readonly HealthCheck[];
  mascots: readonly MascotSummary[];
  /** Most recently changed first. */
  videos: readonly VideoSummary[];
  jobs: readonly Job[];
}

const ELEVENLABS_CHECK = 'elevenlabs';

function busy(jobs: readonly Job[], kind: 'voice' | 'video', video: string): boolean {
  return jobs.some(
    (job) =>
      job.params.kind === kind &&
      'video' in job.params &&
      job.params.video === video &&
      ACTIVE_STATUSES.has(job.status),
  );
}

function healthAction(check: HealthCheck): NextAction {
  const blocker = check.status === 'error';
  return {
    id: `health:${check.id}`,
    weight: blocker ? 'blocker' : 'todo',
    title: `${blocker ? 'Réparer' : 'Régler'} : ${check.label}`,
    detail: check.fix ?? check.detail,
    target: { module: 'reglages' },
  };
}

function mascotActions(mascots: readonly MascotSummary[]): NextAction[] {
  const actions: NextAction[] = mascots
    .filter((m) => m.error)
    .map((m) => ({
      id: `mascot:${m.id}:broken`,
      weight: 'blocker',
      title: `Réparer la mascotte « ${m.id} »`,
      detail: 'Son fichier est invalide : demande à Claude de le réparer.',
      target: { module: 'mascottes', id: m.id },
    }));
  if (!mascots.some((m) => m.mascot)) {
    actions.push({
      id: 'mascot:none',
      weight: 'blocker',
      title: 'Créer une mascotte',
      detail: 'Chaque vidéo a besoin d’une mascotte : demande à Claude d’en créer une (look, personnalité, voix).',
      target: { module: 'mascottes' },
    });
  }
  return actions;
}

function voiceAction(video: VideoSummary, state: AtelierState): NextAction {
  const key = state.checks.find((c) => c.id === ELEVENLABS_CHECK);
  if (key && key.status !== 'ok') {
    return { ...healthAction(key), detail: `Il faut la clé ElevenLabs pour donner sa voix à « ${video.title} ».` };
  }
  const mascot = state.mascots.find((m) => m.id === video.mascot)?.mascot;
  if (mascot && !mascot.voice.voiceId) {
    return {
      id: `mascot:${mascot.id}:voice`,
      weight: 'todo',
      title: `Choisir la voix de ${mascot.name}`,
      detail: `Pour donner sa voix à « ${video.title} ».`,
      target: { module: 'mascottes', id: mascot.id },
    };
  }
  return {
    id: `video:${video.id}:voice`,
    weight: 'todo',
    title: `Générer la voix de « ${video.title} »`,
    detail: `${plural(video.voiceMissing, 'phrase', 'phrases')} sans voix à jour (consomme des crédits ElevenLabs).`,
    target: { module: 'studio', id: video.id },
  };
}

function videoAction(video: VideoSummary, state: AtelierState): NextAction | undefined {
  const target = { module: 'studio', id: video.id } as const;
  switch (videoStage(video)) {
    case 'broken':
      return {
        id: `video:${video.id}:broken`,
        weight: 'blocker',
        title: `Réparer la vidéo « ${video.id} »`,
        detail: 'Son fichier est invalide : demande à Claude de le réparer.',
        target,
      };
    case 'voice':
      return busy(state.jobs, 'voice', video.id) ? undefined : voiceAction(video, state);
    case 'render':
      if (busy(state.jobs, 'video', video.id)) return undefined;
      return {
        id: `video:${video.id}:render`,
        weight: 'todo',
        title: `Rendre le MP4 de « ${video.title} »`,
        detail: video.files.mp4 ? 'Le script ou la voix a changé depuis le dernier rendu.' : 'Pas encore de MP4.',
        target,
      };
    case 'ready':
      return {
        id: `video:${video.id}:publish`,
        weight: 'todo',
        title: `Publier « ${video.title} »`,
        detail: 'Le MP4 est à jour : légende, hashtags et couverture sont dans l’onglet Publication.',
        target,
      };
    case 'published':
      return undefined;
  }
}

export function nextActions(state: AtelierState): NextAction[] {
  const found = new Map<string, NextAction>();
  const add = (action: NextAction | undefined) => {
    if (action && !found.has(action.id)) found.set(action.id, action);
  };
  for (const check of state.checks) if (check.status === 'error') add(healthAction(check));
  for (const action of mascotActions(state.mascots)) add(action);
  for (const video of state.videos) add(videoAction(video, state));
  if (state.videos.length === 0 && state.mascots.some((m) => m.mascot)) {
    add({
      id: 'video:first',
      weight: 'todo',
      title: 'Créer la première vidéo',
      detail: 'Une idée en une phrase : Claude écrit le script, tu retouches, l’Atelier fait le reste.',
      target: { module: 'studio' },
    });
  }
  for (const check of state.checks) if (check.status === 'warn') add(healthAction(check));
  const all = [...found.values()];
  return [...all.filter((a) => a.weight === 'blocker'), ...all.filter((a) => a.weight === 'todo')];
}
