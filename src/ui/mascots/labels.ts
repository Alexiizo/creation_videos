// What the mascot's options are called in the Atelier (French).

import type {
  Accessory,
  EarStyle,
  EyeStyle,
  HairStyle,
  HeadShape,
  NoseStyle,
  OutfitKind,
  Species,
} from '../../shared/schemas/mascot';

type Labels<T extends string> = Record<T, string>;

export const SPECIES_LABELS: Labels<Species> = { human: 'Humain', creature: 'Créature' };

export const HEAD_LABELS: Labels<HeadShape> = { round: 'Ronde', oval: 'Ovale', bean: 'Haricot', square: 'Carrée' };

export const EYE_LABELS: Labels<EyeStyle> = { big: 'Grands yeux', dot: 'Points' };

export const NOSE_LABELS: Labels<NoseStyle> = { button: 'Bouton', soft: 'Doux', line: 'Trait', none: 'Aucun' };

export const EAR_LABELS: Labels<EarStyle> = {
  human: 'Humaines',
  none: 'Aucune',
  cat: 'Chat',
  bear: 'Ours',
  bunny: 'Lapin',
};

export const HAIR_LABELS: Labels<HairStyle> = {
  none: 'Aucun',
  short: 'Courts',
  messy: 'En bataille',
  curly: 'Bouclés',
  sidepart: 'Raie sur le côté',
  bob: 'Carré',
  long: 'Longs',
  bun: 'Chignon',
  buzz: 'Rasés',
  ponytail: 'Queue de cheval',
  tuft: 'Mèche',
};

export const OUTFIT_LABELS: Labels<OutfitKind> = {
  hoodie: 'Sweat à capuche',
  tshirt: 'T-shirt',
  shirt: 'Chemise',
  jacket: 'Veste',
  sweater: 'Pull',
  none: 'Aucun',
};

export const ACCESSORY_LABELS: Labels<Accessory> = {
  glasses: 'Lunettes',
  'round-glasses': 'Lunettes rondes',
  sunglasses: 'Lunettes de soleil',
  cap: 'Casquette',
  beanie: 'Bonnet',
  headphones: 'Casque audio',
  earrings: 'Boucles d’oreilles',
  freckles: 'Taches de rousseur',
  beard: 'Barbe',
  mustache: 'Moustache',
};
