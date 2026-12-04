// Live events from the Atelier (one EventSource for the whole page): job progress, files changed by Claude or a job.

import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import type { AtelierEvent } from '../../shared/api';

type Listener = (event: AtelierEvent) => void;

interface EventsValue {
  connected: boolean;
  subscribe(listener: Listener): () => void;
}

const EventsContext = createContext<EventsValue | undefined>(undefined);

function parse(data: string): AtelierEvent | undefined {
  try {
    return JSON.parse(data) as AtelierEvent;
  } catch {
    return undefined;
  }
}

export function EventsProvider({ children }: { children: ReactNode }) {
  const listeners = useRef(new Set<Listener>());
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource('/api/events');
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (message) => {
      const event = parse(message.data);
      if (!event) return;
      for (const listener of listeners.current) listener(event);
    };
    return () => source.close();
  }, []);

  const value = useRef<EventsValue>({
    connected: false,
    subscribe(listener) {
      listeners.current.add(listener);
      return () => listeners.current.delete(listener);
    },
  });

  return <EventsContext.Provider value={{ ...value.current, connected }}>{children}</EventsContext.Provider>;
}

function useEvents(): EventsValue {
  const value = useContext(EventsContext);
  if (!value) throw new Error('useEvents outside EventsProvider');
  return value;
}

export function useConnected(): boolean {
  return useEvents().connected;
}

/** Calls `listener` for every live event (the latest listener is always used). */
export function useAtelierEvent(listener: Listener): void {
  const { subscribe } = useEvents();
  const latest = useRef(listener);
  latest.current = listener;
  useEffect(() => subscribe((event) => latest.current(event)), [subscribe]);
}
