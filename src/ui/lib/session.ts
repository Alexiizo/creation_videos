// Tells the Atelier what Alexis has open (module, video, line, playhead...), so that Claude — in the panel or in Claude
// Code — understands "here", "this line", "what I just did".

import { useEffect, useRef } from 'react';
import type { SessionUpdate } from '../../shared/schemas/session';
import { api } from './api';

/** Small enough to feel live, large enough not to write at every frame of the preview. */
const DEBOUNCE_MS = 700;

type OpenState = Omit<SessionUpdate, 'action'>;

let latest: OpenState = { module: 'pilotage' };
const parts = new Map<string, Partial<OpenState>>();
let timer: ReturnType<typeof setTimeout> | undefined;

function send(body: SessionUpdate): void {
  api.post('/api/session', body).catch((error: unknown) => console.warn('session', error));
}

function schedule(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    latest = Object.assign({ module: 'pilotage' }, ...parts.values()) as OpenState;
    send(latest);
  }, DEBOUNCE_MS);
}

/** Each part of the page reports what it shows; the parts are merged (later parts win). */
export function useSessionPart(key: string, part: Partial<OpenState> | undefined): void {
  const serialized = JSON.stringify(part ?? {});
  const previous = useRef('');
  useEffect(() => {
    if (serialized === previous.current) return;
    previous.current = serialized;
    parts.set(key, JSON.parse(serialized) as Partial<OpenState>);
    schedule();
  }, [key, serialized]);
  useEffect(
    () => () => {
      parts.delete(key);
      schedule();
    },
    [key],
  );
}

/** Something Alexis just did, for Claude's context ("a écouté la phrase l3"). */
export function noteAction(action: string): void {
  send({ ...latest, action });
}
