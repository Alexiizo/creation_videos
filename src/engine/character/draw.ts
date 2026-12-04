// Draws the whole mascot for one pose. Layer order, back to front: back hair → body → ears → head (cel-shaded) →
// face → front hair and headwear → effects → arms and hands.

import type { MascotLook } from '../../shared/schemas/mascot';
import { withAlpha } from '../core/color';
import { type BodyMotion, drawBody } from './body';
import { drawEffects } from './effects';
import { drawBrows, drawCheeks, drawEyes, drawMouth, drawNose } from './face';
import { drawEars, drawFacialHair, drawHairBack, drawHairFront, drawHeadwear } from './hair';
import { drawGestures } from './hands';
import type { Pose } from './pose';
import { type Colors, colorsOf, type Geometry, geometryOf, headOutline, tracePolygon } from './rig';

export interface CharacterStyle {
  look: MascotLook;
  /** Stable per mascot (hair curls…). */
  seed: number;
  /** What the phone shows when the mascot holds one (the app!). */
  phoneScreen?: CanvasImageSource;
}

/** The head turns around the neck, not around its centre. */
function headTransform(ctx: CanvasRenderingContext2D, g: Geometry, pose: Pose): void {
  ctx.translate(0, pose.bob * g.R);
  ctx.translate(0, 0.95 * g.R);
  ctx.rotate(pose.face.tilt);
  ctx.translate(0, -0.95 * g.R);
}

/** Skin with a cel-shaded crescent on the side away from the light, and a soft highlight. */
function drawHead(ctx: CanvasRenderingContext2D, look: MascotLook, c: Colors, g: Geometry, width: number): void {
  const outline = headOutline(look, g);
  tracePolygon(ctx, outline);
  ctx.fillStyle = c.skinShade;
  ctx.fill();
  ctx.save();
  tracePolygon(ctx, outline);
  ctx.clip();
  const dx = -0.1 * g.R;
  const dy = -0.07 * g.R;
  tracePolygon(
    ctx,
    outline.map(([x, y]) => [x * 0.985 + dx, y * 0.985 + dy] as const),
  );
  ctx.fillStyle = c.skin;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-g.hw * 0.42 + g.fx * 0.2, -g.hh * 0.45, g.R * 0.3, g.R * 0.2, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = withAlpha(c.skinLight, 0.4);
  ctx.fill();
  ctx.restore();
  tracePolygon(ctx, outline);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function drawCharacter(ctx: CanvasRenderingContext2D, style: CharacterStyle, pose: Pose): void {
  const { look } = style;
  const c = colorsOf(look);
  const g = geometryOf(look, pose.face);
  const width = look.outline.width;
  const motion: BodyMotion = { shoulders: pose.face.shoulders, breath: pose.breath };

  ctx.save();
  // Leaning towards the camera scales the whole mascot around the chest.
  const lean = 1 + pose.face.lean;
  ctx.translate(0, 1.6 * g.R);
  ctx.scale(lean, lean);
  ctx.translate(0, -1.6 * g.R);

  ctx.save();
  headTransform(ctx, g, pose);
  drawHairBack(ctx, look, c, g, pose.sway, width);
  ctx.restore();

  drawBody(ctx, look, c, g, motion, width);

  ctx.save();
  headTransform(ctx, g, pose);
  drawEars(ctx, look, c, g, width);
  drawHead(ctx, look, c, g, width);
  drawCheeks(ctx, look, c, g, pose.face);
  drawEyes(ctx, look, c, g, pose.face, pose.blink, width);
  drawBrows(ctx, look, c, g, pose.face);
  drawNose(ctx, look, c, g, width);
  drawFacialHair(ctx, look, c, g, width);
  drawMouth(ctx, c, g, pose.face, pose.mouth, width);
  drawHairFront(ctx, look, c, g, style.seed, width);
  drawHeadwear(ctx, look, c, g, width);
  drawEffects(ctx, pose.effects, g, c, width);
  ctx.restore();

  const sleeve = look.species === 'creature' || look.outfit.kind === 'none' ? c.skin : c.outfit;
  drawGestures(ctx, pose.gestures, g, motion, { colors: c, sleeve, width, screen: style.phoneScreen });
  ctx.restore();
}

/** Bounding circle of the face on screen, in character space (for "never cover the face" checks). */
export function faceBounds(look: MascotLook, pose: Pose): { x: number; y: number; r: number } {
  const g = geometryOf(look, pose.face);
  return { x: g.fx * 0.6, y: g.R * 0.2 + pose.bob * g.R, r: Math.max(g.hw, g.hh) * 1.02 };
}
