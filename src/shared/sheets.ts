// The contact sheets of a mascot (drawn by src/render/sheets.ts, shown by the Atelier).

export const SHEET_NAMES = ['expressions', 'gestures', 'effects'] as const;
export type SheetName = (typeof SHEET_NAMES)[number];

export const SHEET_TITLES: Record<SheetName, string> = {
  expressions: 'Expressions',
  gestures: 'Gestes',
  effects: 'Effets et actions du visage',
};
