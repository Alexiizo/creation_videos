// The Atelier's modules, as the menu shows them.

import {
  BookOpen,
  Clapperboard,
  FolderKanban,
  Gauge,
  type LucideIcon,
  Radar,
  Send,
  Settings,
  Smile,
} from 'lucide-react';
import type { Module } from '../shared/schemas/session';

export interface ModuleInfo {
  label: string;
  icon: LucideIcon;
  /** One sentence: what the module is for. */
  description: string;
  /** The roadmap phase that brings it (absent: available now). */
  phase?: string;
}

export const MODULE_INFO: Record<Module, ModuleInfo> = {
  pilotage: { label: 'Pilotage', icon: Gauge, description: 'Où en est tout, et la prochaine action.' },
  radar: {
    label: 'Radar',
    icon: Radar,
    description: 'Trouver des idées d’apps que les gens paient, preuves à l’appui.',
    phase: 'P2',
  },
  projets: {
    label: 'Projets',
    icon: FolderKanban,
    description: 'Chaque app : dossier produit, construction, lancement, croissance.',
    phase: 'P3',
  },
  studio: {
    label: 'Studio',
    icon: Clapperboard,
    description: 'Les vidéos : script, voix, aperçu, rendu, publication.',
  },
  mascottes: { label: 'Mascottes', icon: Smile, description: 'Les personnages : look, expressions, voix.' },
  prospection: {
    label: 'Prospection',
    icon: Send,
    description: 'Démarchage conforme : prospects, messages, envois, réponses.',
    phase: 'P6',
  },
  savoir: {
    label: 'Savoir',
    icon: BookOpen,
    description: 'La vision, la feuille de route, les leçons, les playbooks.',
  },
  reglages: { label: 'Réglages', icon: Settings, description: 'Santé de l’outil et clés.' },
};

export const MENU: readonly Module[] = [
  'pilotage',
  'radar',
  'projets',
  'studio',
  'mascottes',
  'prospection',
  'savoir',
  'reglages',
];
