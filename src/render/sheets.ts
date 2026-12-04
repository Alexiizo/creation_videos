// The three contact sheets of a mascot: expressions (face), gestures (half body), effects and face actions.

import { BODY_CROP, type Crop, FACE_CROP } from '../engine/character/still';
import { EFFECTS, type Effect, EMOTIONS, type Emotion, FACE_ACTIONS, GESTURES } from '../shared/schemas/video';
import { SHEET_TITLES, type SheetName } from '../shared/sheets';
import type { SheetCell, SheetRequest } from './page/api';

export interface SheetSection {
  name: SheetName;
  title: string;
  cells: SheetCell[];
  crop: Crop;
  columns: number;
  cellWidth: number;
  cellHeight: number;
}

/** The emotion each effect naturally goes with. */
const EFFECT_EMOTION: Record<Effect, Emotion> = {
  sweat: 'cringe',
  anger: 'angry',
  sparkle: 'excited',
  question: 'confused',
  exclaim: 'shocked',
  hearts: 'happy',
  tears: 'sad',
  'shock-lines': 'shocked',
  idea: 'excited',
};

export const SHEET_SECTIONS: readonly SheetSection[] = [
  {
    name: 'expressions',
    title: SHEET_TITLES.expressions,
    cells: EMOTIONS.map((emotion) => ({ label: emotion, emotion, gesture: 'none' })),
    crop: FACE_CROP,
    columns: 5,
    cellWidth: 360,
    cellHeight: 360,
  },
  {
    name: 'gestures',
    title: SHEET_TITLES.gestures,
    cells: GESTURES.filter((gesture) => gesture !== 'none').map((gesture) => ({
      label: gesture,
      emotion: 'neutral',
      gesture,
      text: gesture === 'count' ? 'Il y a trois raisons.' : undefined,
    })),
    crop: BODY_CROP,
    columns: 5,
    cellWidth: 360,
    cellHeight: 410,
  },
  {
    name: 'effects',
    title: SHEET_TITLES.effects,
    cells: [
      ...EFFECTS.map((effect) => ({
        label: effect,
        emotion: EFFECT_EMOTION[effect],
        gesture: 'none' as const,
        effects: [effect],
      })),
      ...FACE_ACTIONS.map((action) => ({
        label: action,
        emotion: 'neutral' as const,
        gesture: 'none' as const,
        action,
      })),
    ],
    crop: BODY_CROP,
    columns: 5,
    cellWidth: 360,
    cellHeight: 410,
  },
];

export function sheetRequest(section: SheetSection, mascot: SheetRequest['mascot']): SheetRequest {
  return {
    mascot,
    title: `${mascot.name} — ${section.title}`,
    cells: section.cells,
    columns: section.columns,
    cellWidth: section.cellWidth,
    cellHeight: section.cellHeight,
    crop: section.crop,
    background: '#f3efe8',
  };
}
