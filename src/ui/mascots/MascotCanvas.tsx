// The mascot drawn by the real engine, in the page: saying a line in a loop (blinks, mouth, gesture), or still. Every
// change of the look is visible at once, exactly as a video will show it.

import { useEffect, useMemo, useRef } from 'react';
import { computePose } from '../../engine/character/pose';
import { type Crop, drawFramed, type StillCell, settledPose, stillTimeline } from '../../engine/character/still';
import type { Mascot } from '../../shared/schemas/mascot';

/** Silence after the line before it starts again. */
const LOOP_REST_S = 0.9;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

interface MascotCanvasProps {
  mascot: Mascot;
  cell: StillCell;
  crop: Crop;
  /** Pixel size of the drawing (the canvas is scaled by CSS to its box). */
  width: number;
  height: number;
  animate?: boolean;
  label: string;
  className?: string;
}

export function MascotCanvas({
  mascot,
  cell,
  crop,
  width,
  height,
  animate = false,
  label,
  className = '',
}: MascotCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const timeline = useMemo(() => stillTimeline(mascot, cell), [mascot, cell]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const box = { x: 0, y: 0, width, height };
    const draw = (pose: ReturnType<typeof settledPose>) => {
      ctx.clearRect(0, 0, width, height);
      drawFramed(ctx, mascot, pose, box, crop);
    };
    if (!animate || window.matchMedia(REDUCED_MOTION).matches) {
      draw(settledPose(timeline));
      return;
    }
    const loop = timeline.duration + LOOP_REST_S;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = ((now - started) / 1000) % loop;
      draw(computePose(timeline, Math.min(t, timeline.duration)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mascot, timeline, crop, width, height, animate]);

  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      className={`block h-auto w-full ${className}`}
    />
  );
}
