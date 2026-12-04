// Where inserts go. "top": in the band above the face (the camera steps the mascot down just enough); "cutaway": the
// insert takes the screen and the mascot leaves it (B-roll), the voice goes on.

import type { Overlay } from '../../shared/schemas/video';
import { SAFE, TOP_BAND } from '../frame';

export type Layout = 'top' | 'cutaway';

export function overlayLayout(overlay: Overlay): Layout {
  return 'layout' in overlay ? overlay.layout : 'top';
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The top band, above the stepped-down face. */
export const TOP_BOX: Box = { x: TOP_BAND.left, y: TOP_BAND.top, width: TOP_BAND.right - TOP_BAND.left, height: 520 };

/** A cutaway insert: the safe area minus the caption zone at the bottom. */
export const CUTAWAY_BOX: Box = {
  x: SAFE.left + 20,
  y: SAFE.top + 40,
  width: SAFE.buttons.x - SAFE.left - 40,
  height: 860,
};

/** Sizes shared by the drawing of inserts and the camera that makes room for them. */
export const INSERT = {
  card: { maxSize: 70, padding: 80, lineGap: 1.15, sidePadding: 120 },
  list: { title: 100, maxRow: 110, padding: 40 },
  chat: { header: 90, font: 48, padding: 40, bubblePadding: 32, gap: 16 },
  versus: { header: 130, row: 84, padding: 20 },
  stat: { height: 390 },
  comment: { header: 96, font: 44, padding: 30 },
  cta: { height: 380 },
} as const;

/** Average glyph width of the display font, in ems (used to estimate wrapping without measuring). */
const GLYPH_EM = 0.55;

function estimatedLines(text: string, size: number, width: number, maxLines: number): number {
  const perLine = Math.max(1, Math.floor(width / (size * GLYPH_EM)));
  return Math.min(maxLines, Math.max(1, Math.ceil(text.length / perLine)));
}

/** How tall a top insert will be (a little over rather than under: it must never cover the hair line). */
export function overlayHeight(o: Overlay): number {
  const width = TOP_BOX.width;
  switch (o.kind) {
    case 'card': {
      const lines = estimatedLines(o.text, INSERT.card.maxSize, width - INSERT.card.sidePadding, 4);
      return lines * INSERT.card.maxSize * INSERT.card.lineGap + INSERT.card.padding + 20;
    }
    case 'image':
      return TOP_BOX.height;
    case 'list': {
      const title = o.title ? INSERT.list.title : 0;
      const row = Math.min(INSERT.list.maxRow, (TOP_BOX.height - title - INSERT.list.padding) / o.items.length);
      return title + row * o.items.length + INSERT.list.padding;
    }
    case 'stat':
      return INSERT.stat.height;
    case 'chat': {
      const bubbles = o.messages.reduce(
        (sum, m) =>
          sum +
          estimatedLines(m.text, INSERT.chat.font, width * 0.62, 4) * INSERT.chat.font * 1.2 +
          INSERT.chat.bubblePadding +
          INSERT.chat.gap,
        0,
      );
      return Math.min(TOP_BOX.height, (o.title ? INSERT.chat.header : 0) + bubbles + INSERT.chat.padding + 24);
    }
    case 'comment':
      return (
        INSERT.comment.header +
        estimatedLines(o.text, INSERT.comment.font, width - 140, 4) * INSERT.comment.font * 1.18 +
        INSERT.comment.padding
      );
    case 'versus':
      return (
        INSERT.versus.header +
        Math.max(o.left.items.length, o.right.items.length) * INSERT.versus.row +
        INSERT.versus.padding
      );
    case 'cta':
      return INSERT.cta.height;
  }
}
