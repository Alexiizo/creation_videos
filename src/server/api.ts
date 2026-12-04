// The Atelier's API (/api/...). Every input is validated (zod); every answer is JSON. Errors are explained in French
// by the error handler (http.ts).

import { Router } from 'express';
import { z } from 'zod';
import type { KnowledgeDoc } from '../shared/api';
import { Slug } from '../shared/schemas/common';
import { ClaudeScope, JobId, NewJob } from '../shared/schemas/job';
import { SessionUpdate } from '../shared/schemas/session';
import { AskClaude, askClaude, claudeStatus, newConversation, undoRequest } from './claude/ask';
import { HttpError } from './errors';
import type { EventHub } from './events';
import { checkHealth } from './health';
import type { JobRunner } from './jobs/runner';
import { listJobs } from './jobs/store';
import { noteAction, updateSession } from './session';
import { listKnowledge, readKnowledge } from './store/knowledge';
import { getMascot, listMascots, SaveMascot, saveMascot } from './store/mascots';
import { createVideo, getVideo, listVideos, NewVideo, SaveVideo, saveVideo } from './store/videos';

/** Jobs sent to the interface at load (live events keep it up to date afterwards). */
const JOBS_LISTED = 60;

export interface ApiDeps {
  runner: JobRunner;
  hub: EventHub;
}

/** "atelier" or "video:<id>" (the scope of a Claude conversation, as a query parameter). */
const ScopeParam = z.string().transform((value, ctx) => {
  const [kind, video] = value.split(':');
  const parsed = ClaudeScope.safeParse(kind === 'video' ? { kind, video } : { kind });
  if (parsed.success) return parsed.data;
  ctx.addIssue({ code: 'custom', message: 'périmètre invalide' });
  return z.NEVER;
});

export function apiRouter({ runner, hub }: ApiDeps): Router {
  const api = Router();

  api.get('/health', async (_req, res) => {
    res.json(await checkHealth());
  });
  api.get('/events', (req, res) => hub.connect(req, res));
  api.post('/session', async (req, res) => {
    await updateSession(SessionUpdate.parse(req.body));
    res.json({ ok: true });
  });

  api.get('/videos', async (_req, res) => {
    res.json(await listVideos());
  });
  api.post('/videos', async (req, res) => {
    const saved = await createVideo(NewVideo.parse(req.body));
    await noteAction(`a créé la vidéo « ${saved.video.title} » (${saved.video.id})`);
    res.status(201).json(saved);
  });
  api.get('/videos/:id', async (req, res) => {
    res.json(await getVideo(Slug.parse(req.params.id)));
  });
  api.put('/videos/:id', async (req, res) => {
    const id = Slug.parse(req.params.id);
    const saved = await saveVideo(id, SaveVideo.parse(req.body));
    await noteAction(`a enregistré la vidéo ${id}`);
    res.json(saved);
  });

  api.get('/mascots', async (_req, res) => {
    res.json(await listMascots());
  });
  api.get('/mascots/:id', async (req, res) => {
    res.json(await getMascot(Slug.parse(req.params.id)));
  });
  api.put('/mascots/:id', async (req, res) => {
    const id = Slug.parse(req.params.id);
    const saved = await saveMascot(id, SaveMascot.parse(req.body));
    await noteAction(`a enregistré la mascotte ${id}`);
    res.json(saved);
  });

  api.get('/jobs', async (_req, res) => {
    res.json(await listJobs(JOBS_LISTED));
  });
  api.post('/jobs', async (req, res) => {
    const { params } = NewJob.parse(req.body);
    if (params.kind === 'claude') throw new HttpError(400, 'Les demandes à Claude passent par /api/claude/ask.');
    const job = await runner.create(params);
    await noteAction(`a lancé : ${job.title}`);
    res.status(201).json(job);
  });
  api.post('/jobs/:id/stop', async (req, res) => {
    res.json(await runner.stopJob(JobId.parse(req.params.id)));
  });
  api.post('/jobs/:id/resume', async (req, res) => {
    res.json(await runner.resume(JobId.parse(req.params.id)));
  });
  api.post('/jobs/:id/retry', async (req, res) => {
    res.status(201).json(await runner.retry(JobId.parse(req.params.id)));
  });
  api.post('/jobs/:id/undo', async (req, res) => {
    res.json(await undoRequest(JobId.parse(req.params.id)));
  });

  api.get('/claude/status', async (req, res) => {
    res.json(await claudeStatus(ScopeParam.parse(req.query.scope)));
  });
  api.post('/claude/ask', async (req, res) => {
    res.status(201).json(await askClaude(runner, AskClaude.parse(req.body)));
  });
  api.post('/claude/new', async (req, res) => {
    res.json(await newConversation(ClaudeScope.parse(req.body?.scope)));
  });

  api.get('/knowledge', async (_req, res) => {
    res.json(await listKnowledge());
  });
  api.get('/knowledge/doc', async (req, res) => {
    const path = z.string().min(1).max(200).parse(req.query.path);
    const doc: KnowledgeDoc = { path, text: await readKnowledge(path) };
    res.json(doc);
  });

  api.use((_req, res) => {
    res.status(404).json({ error: 'Adresse inconnue de l’API.' });
  });
  return api;
}
