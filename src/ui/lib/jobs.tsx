// The background jobs, live: loaded once, then kept up to date by the Atelier's events.

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Job, JobParamsInput } from '../../shared/schemas/job';
import { api } from './api';
import { useAtelierEvent } from './events';

interface JobsValue {
  /** Most recent first. */
  jobs: Job[];
  start(params: Exclude<JobParamsInput, { kind: 'claude' }>): Promise<Job>;
  stop(id: string): Promise<Job>;
  resume(id: string): Promise<Job>;
  retry(id: string): Promise<Job>;
  /** Puts a job received from the server in the list (after a request, before its event arrives). */
  remember(job: Job): void;
}

const JobsContext = createContext<JobsValue | undefined>(undefined);

function upsert(jobs: Job[], job: Job): Job[] {
  const index = jobs.findIndex((j) => j.id === job.id);
  if (index >= 0) {
    // Events may arrive out of order: never go back to an older state.
    const current = jobs[index];
    if (current && current.updatedAt > job.updatedAt) return jobs;
    return jobs.map((j, i) => (i === index ? job : j));
  }
  return [job, ...jobs].sort((a, b) => b.id.localeCompare(a.id));
}

export function JobsProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<Job[]>([]);

  useEffect(() => {
    api
      .get<Job[]>('/api/jobs')
      .then((loaded) => setJobs((current) => loaded.reduce(upsert, current)))
      .catch((error: unknown) => console.error(error));
  }, []);

  useAtelierEvent((event) => {
    if (event.type === 'job') setJobs((current) => upsert(current, event.job));
  });

  const remember = useCallback((job: Job) => setJobs((current) => upsert(current, job)), []);
  const call = useCallback(
    async (promise: Promise<Job>) => {
      const job = await promise;
      remember(job);
      return job;
    },
    [remember],
  );

  const value = useMemo<JobsValue>(
    () => ({
      jobs,
      start: (params) => call(api.post<Job>('/api/jobs', { params })),
      stop: (id) => call(api.post<Job>(`/api/jobs/${id}/stop`)),
      resume: (id) => call(api.post<Job>(`/api/jobs/${id}/resume`)),
      retry: (id) => call(api.post<Job>(`/api/jobs/${id}/retry`)),
      remember,
    }),
    [jobs, call, remember],
  );
  return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
}

export function useJobs(): JobsValue {
  const value = useContext(JobsContext);
  if (!value) throw new Error('useJobs outside JobsProvider');
  return value;
}

/** The latest job matching `test` (e.g. the latest render of a video). */
export function useLatestJob(test: (job: Job) => boolean): Job | undefined {
  const { jobs } = useJobs();
  return jobs.find(test);
}
