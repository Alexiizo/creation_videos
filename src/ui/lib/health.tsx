// Is the Atelier ready (Chromium, ffmpeg, Claude, ElevenLabs key)? Checked at load and on demand.

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Health, HealthCheck } from '../../shared/api';
import { api } from './api';

interface HealthValue {
  health: Health | undefined;
  refresh(): Promise<void>;
  check(id: string): HealthCheck | undefined;
}

const HealthContext = createContext<HealthValue | undefined>(undefined);

export function HealthProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<Health>();
  const refresh = useCallback(async () => setHealth(await api.get<Health>('/api/health')), []);
  useEffect(() => {
    refresh().catch((error: unknown) => console.error(error));
  }, [refresh]);
  const value = useMemo<HealthValue>(
    () => ({ health, refresh, check: (id) => health?.checks.find((c) => c.id === id) }),
    [health, refresh],
  );
  return <HealthContext.Provider value={value}>{children}</HealthContext.Provider>;
}

export function useHealth(): HealthValue {
  const value = useContext(HealthContext);
  if (!value) throw new Error('useHealth outside HealthProvider');
  return value;
}
