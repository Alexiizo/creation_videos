// Contact sheets: the mascot in every expression, gesture and effect, each cell posed through the REAL pipeline
// (engine/character/still.ts), so the sheet shows exactly what a video will show.

import { type Box, drawFramed, settledPose, stillTimeline } from '../../engine/character/still';
import { inkOn } from '../../engine/core/color';
import { FONT } from '../../engine/fonts';
import type { SheetCell, SheetRequest } from './api';

const TITLE_HEIGHT = 70;
const LABEL_SIZE = 22;
const LABEL_INSET = { x: 12, y: 10 };

function drawCell(ctx: CanvasRenderingContext2D, request: SheetRequest, cell: SheetCell, x: number, y: number): void {
  const box: Box = { x, y, width: request.cellWidth, height: request.cellHeight };
  drawFramed(ctx, request.mascot, settledPose(stillTimeline(request.mascot, cell)), box, request.crop);
  ctx.font = `800 ${LABEL_SIZE}px ${FONT.display}`;
  ctx.fillStyle = inkOn(request.background);
  ctx.textBaseline = 'top';
  ctx.fillText(cell.label, x + LABEL_INSET.x, y + LABEL_INSET.y);
}

export function drawSheet(request: SheetRequest): string {
  const rows = Math.ceil(request.cells.length / request.columns);
  const canvas = document.createElement('canvas');
  canvas.width = request.columns * request.cellWidth;
  canvas.height = TITLE_HEIGHT + rows * request.cellHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.fillStyle = request.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `900 34px ${FONT.display}`;
  ctx.fillStyle = inkOn(request.background);
  ctx.textBaseline = 'middle';
  ctx.fillText(request.title, 16, TITLE_HEIGHT / 2);
  request.cells.forEach((cell, i) => {
    const x = (i % request.columns) * request.cellWidth;
    const y = TITLE_HEIGHT + Math.floor(i / request.columns) * request.cellHeight;
    drawCell(ctx, request, cell, x, y);
  });
  // Cell borders, so neighbours never seem to touch.
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < request.cells.length; i++) {
    const x = (i % request.columns) * request.cellWidth;
    const y = TITLE_HEIGHT + Math.floor(i / request.columns) * request.cellHeight;
    ctx.strokeRect(x, y, request.cellWidth, request.cellHeight);
  }
  return canvas.toDataURL('image/png');
}
