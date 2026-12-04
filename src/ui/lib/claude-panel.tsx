// The Claude panel's state for the whole page: open or closed (kept across reloads, Ctrl+K), and a request a screen
// proposes ("Demander à Claude…") that the panel puts in its input, for Alexis to read, change and send.

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'atelier.claude-panel';
const TOGGLE_KEY = 'k';

export interface Proposal {
  prompt: string;
  /** Changes at each proposal, even of the same text. */
  id: number;
}

interface ClaudePanelValue {
  open: boolean;
  toggle(): void;
  close(): void;
  propose(prompt: string): void;
  proposal: Proposal | undefined;
}

const ClaudePanelContext = createContext<ClaudePanelValue | undefined>(undefined);

function storedOpen(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'open';
  } catch {
    return false;
  }
}

export function ClaudePanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(storedOpen);
  const [proposal, setProposal] = useState<Proposal>();

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, open ? 'open' : 'closed');
    } catch {
      // Private browsing: the panel simply starts closed next time.
    }
  }, [open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === TOGGLE_KEY && (event.ctrlKey || event.metaKey) && !event.altKey) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggle = useCallback(() => setOpen((current) => !current), []);
  const close = useCallback(() => setOpen(false), []);
  const propose = useCallback((prompt: string) => {
    setProposal((current) => ({ prompt, id: (current?.id ?? 0) + 1 }));
    setOpen(true);
  }, []);

  const value = useMemo(() => ({ open, toggle, close, propose, proposal }), [open, toggle, close, propose, proposal]);
  return <ClaudePanelContext.Provider value={value}>{children}</ClaudePanelContext.Provider>;
}

export function useClaudePanel(): ClaudePanelValue {
  const value = useContext(ClaudePanelContext);
  if (!value) throw new Error('useClaudePanel outside ClaudePanelProvider');
  return value;
}
