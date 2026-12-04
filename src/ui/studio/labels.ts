// What the script's options are called in the Atelier (French).

import type { Effect, Emotion, FaceAction, Gesture, Overlay, Shot } from '../../shared/schemas/video';

export const EMOTION_LABELS: Record<Emotion, string> = {
  neutral: 'Neutre',
  happy: 'Content',
  laugh: 'Rire',
  smug: 'Malicieux',
  skeptical: 'Sceptique',
  shocked: 'Choqué',
  scared: 'Apeuré',
  angry: 'En colère',
  annoyed: 'Agacé',
  sad: 'Triste',
  confused: 'Perdu',
  thinking: 'Pensif',
  excited: 'Surexcité',
  disgusted: 'Dégoûté',
  cringe: 'Gêné',
  deadpan: 'Pince-sans-rire',
  determined: 'Déterminé',
  proud: 'Fier',
  wink: 'Clin d’œil',
  'side-eye': 'Regard en coin',
};

export const GESTURE_LABELS: Record<Gesture, string> = {
  none: 'Aucun',
  'point-camera': 'Montre la caméra',
  'point-up': 'Doigt levé',
  'point-side': 'Montre le côté',
  wave: 'Salue',
  shrug: 'Hausse les épaules',
  facepalm: 'Main sur le front',
  thinking: 'Main au menton',
  count: 'Compte sur ses doigts',
  'thumbs-up': 'Pouce levé',
  'thumbs-down': 'Pouce baissé',
  'hands-cheeks': 'Mains sur les joues',
  stop: 'Main « stop »',
  phone: 'Montre son téléphone',
  'chef-kiss': 'Baiser du chef',
};

export const SHOT_LABELS: Record<Shot, string> = {
  wide: 'Large',
  medium: 'Moyen',
  close: 'Serré',
  extreme: 'Très serré',
};

export const ACTION_LABELS: Record<FaceAction, string> = {
  'eye-roll': 'Lève les yeux au ciel',
  nod: 'Hoche la tête',
  'head-shake': 'Secoue la tête',
  'double-take': 'Double regard',
  gasp: 'Sursaute',
  sigh: 'Soupire',
};

export const EFFECT_LABELS: Record<Effect, string> = {
  sweat: 'Goutte de sueur',
  anger: 'Colère',
  sparkle: 'Étincelles',
  question: 'Point d’interrogation',
  exclaim: 'Point d’exclamation',
  hearts: 'Cœurs',
  tears: 'Larmes',
  'shock-lines': 'Traits de choc',
  idea: 'Idée',
};

export const OVERLAY_LABELS: Record<Overlay['kind'], string> = {
  card: 'Carte',
  image: 'Image',
  list: 'Liste',
  stat: 'Chiffre',
  chat: 'Conversation',
  comment: 'Vrai commentaire',
  versus: 'Comparatif',
  cta: 'Appel à l’action',
};

/** One line describing an insert ("Carte : « Vu ✓✓ 21:42 »"). */
export function overlaySummary(overlay: Overlay): string {
  const label = OVERLAY_LABELS[overlay.kind];
  switch (overlay.kind) {
    case 'card':
      return `${label} : « ${overlay.text} »`;
    case 'image':
      return `${label} : ${overlay.src}`;
    case 'list':
      return `${label}${overlay.title ? ` « ${overlay.title} »` : ''} (${overlay.items.length} éléments)`;
    case 'stat':
      return `${label} : ${overlay.value} ${overlay.label} — source : ${overlay.source}`;
    case 'chat':
      return `${label}${overlay.title ? ` avec ${overlay.title}` : ''} (${overlay.messages.length} messages)`;
    case 'comment':
      return `${label} de ${overlay.author}`;
    case 'versus':
      return `${label} : ${overlay.left.title} / ${overlay.right.title}`;
    case 'cta':
      return `${label} : ${overlay.appName} — « ${overlay.text} »`;
  }
}
