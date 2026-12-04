// Navigation by the address's hash (#/studio/demo): links work, the back button works, a reload keeps the place.

import { useSyncExternalStore } from 'react';
import { MODULES, type Module } from '../../shared/schemas/session';

export interface Route {
  module: Module;
  /** The open item of the module (a video, a mascot, a document). */
  id?: string;
}

const DEFAULT: Route = { module: 'pilotage' };

function isModule(value: string): value is Module {
  return (MODULES as readonly string[]).includes(value);
}

export function parseHash(hash: string): Route {
  const [module = '', ...rest] = hash.replace(/^#\/?/, '').split('/');
  if (!isModule(module)) return DEFAULT;
  const id = rest.length > 0 ? decodeURIComponent(rest.join('/')) : undefined;
  return id ? { module, id } : { module };
}

export function href(module: Module, id?: string): string {
  return id ? `#/${module}/${encodeURIComponent(id)}` : `#/${module}`;
}

export function navigate(module: Module, id?: string): void {
  window.location.hash = href(module, id);
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

let cachedHash = '';
let cachedRoute: Route = DEFAULT;

function snapshot(): Route {
  if (window.location.hash !== cachedHash) {
    cachedHash = window.location.hash;
    cachedRoute = parseHash(cachedHash);
  }
  return cachedRoute;
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot);
}
