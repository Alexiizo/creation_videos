// Editing a file of the workspace (a video, a mascot): the saved version, the draft being typed, its validation, saving
// without ever overwriting someone else's change (Claude edits the same files), live reloads when the file changes.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { z } from 'zod';
import type { AtelierEvent } from '../../shared/api';
import { ApiError, errorText } from './api';
import { useAtelierEvent } from './events';

export interface Issue {
  path: (string | number)[];
  message: string;
}

/** How a live event concerns the edited file: the file itself, or what is made from it (voice, renders, sheets). */
export type EventScope = 'self' | 'around';

export interface FileSource<T, D> {
  schema: z.ZodType<T>;
  load(): Promise<D>;
  value(detail: D): T;
  rev(detail: D): string;
  /** Saves `draft` over revision `rev`; resolves to the new detail. */
  store(draft: T, rev: string, previous: D): Promise<D>;
  scope(event: AtelierEvent): EventScope | undefined;
}

export interface FileEditor<T, D> {
  detail: D | undefined;
  draft: T | undefined;
  /** The draft, when it is valid (what previews show and what can be saved). */
  valid: T | undefined;
  issues: Issue[];
  dirty: boolean;
  saving: boolean;
  loadError: string | undefined;
  /** The file changed on disk (Claude, a job, another tab) while there are unsaved edits. */
  conflict: boolean;
  update(change: (value: T) => T): void;
  save(options?: { overwrite?: boolean }): Promise<boolean>;
  discard(): void;
  reload(): Promise<void>;
}

function validate<T>(schema: z.ZodType<T>, draft: T | undefined): { valid: T | undefined; issues: Issue[] } {
  if (draft === undefined) return { valid: undefined, issues: [] };
  const parsed = schema.safeParse(draft);
  if (parsed.success) return { valid: parsed.data, issues: [] };
  return {
    valid: undefined,
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.filter((part): part is string | number => typeof part !== 'symbol'),
      message: issue.message,
    })),
  };
}

/** `source` must be stable (built with useMemo). */
export function useFileEditor<T, D>(source: FileSource<T, D>): FileEditor<T, D> {
  const [detail, setDetail] = useState<D>();
  const [draft, setDraft] = useState<T>();
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [loadError, setLoadError] = useState<string>();

  const reload = useCallback(async () => {
    try {
      const loaded = await source.load();
      setDetail(loaded);
      setDraft(source.value(loaded));
      setDirty(false);
      setConflict(false);
      setLoadError(undefined);
    } catch (error) {
      setLoadError(errorText(error));
    }
  }, [source]);

  useEffect(() => {
    setDetail(undefined);
    setDraft(undefined);
    void reload();
  }, [reload]);

  /** What is made from the file changed: refresh it, keep the draft (a change of the file itself comes as 'self'). */
  const refreshAround = useCallback(async () => {
    try {
      const loaded = await source.load();
      setDetail((current) => (current && source.rev(current) !== source.rev(loaded) ? current : loaded));
    } catch (error) {
      setLoadError(errorText(error));
    }
  }, [source]);

  useAtelierEvent((event) => {
    const scope = source.scope(event);
    if (scope === 'self') {
      if (dirty) setConflict(true);
      else void reload();
    } else if (scope === 'around') {
      void refreshAround();
    }
  });

  const update = useCallback((change: (value: T) => T) => {
    setDraft((current) => (current === undefined ? current : change(current)));
    setDirty(true);
  }, []);

  const save = useCallback(
    async ({ overwrite = false } = {}): Promise<boolean> => {
      if (draft === undefined || !detail) return false;
      setSaving(true);
      try {
        const rev = overwrite ? source.rev(await source.load()) : source.rev(detail);
        const saved = await source.store(draft, rev, detail);
        setDetail(saved);
        setDraft(source.value(saved));
        setDirty(false);
        setConflict(false);
        void refreshAround();
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) setConflict(true);
        throw error;
      } finally {
        setSaving(false);
      }
    },
    [draft, detail, source, refreshAround],
  );

  const discard = useCallback(() => {
    if (detail) setDraft(source.value(detail));
    setDirty(false);
  }, [detail, source]);

  const { valid, issues } = useMemo(() => validate(source.schema, draft), [source, draft]);

  return { detail, draft, valid, issues, dirty, saving, loadError, conflict, update, save, discard, reload };
}
