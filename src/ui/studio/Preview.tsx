// The live preview: the SAME engine as the final MP4, drawn in the page, with the voice in sync. It follows the
// edits as they are typed (the script is redrawn a moment after each change).

import { Grid2x2, Pause, Play, Repeat, SkipBack } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FRAME } from '../../engine/frame';
import { type LoadedScene, loadScene, type SceneSource, shadeSafeZones } from '../../engine/load';
import type { Timeline } from '../../engine/timeline/types';
import { IconButton, Spinner } from '../components/ui';
import { errorText } from '../lib/api';
import { clock } from '../lib/format';

const MAX_PIXEL_WIDTH = FRAME.width;
/** How often the playhead is reported to the page (the canvas itself redraws at every frame). */
const REPORT_EVERY_MS = 100;

let sharedContext: AudioContext | undefined;
function audioContext(): AudioContext {
  sharedContext ??= new AudioContext();
  return sharedContext;
}

export interface PreviewHandle {
  seek(t: number, play?: boolean): void;
}

interface Clock {
  /** Playhead (s) when playback started, and the audio clock at that moment. */
  startT: number;
  startAt: number;
  sources: AudioBufferSourceNode[];
}

function startVoice(loaded: LoadedScene, context: AudioContext, from: number): AudioBufferSourceNode[] {
  const sources: AudioBufferSourceNode[] = [];
  for (const clip of loaded.scene.timeline.audio) {
    const buffer = loaded.clips.get(clip.file);
    if (!buffer || from >= clip.start + buffer.duration) continue;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(context.currentTime + Math.max(0, clip.start - from), Math.max(0, from - clip.start));
    sources.push(source);
  }
  return sources;
}

export function Preview({
  source,
  handle,
  onTime,
  onTimeline,
}: {
  source: SceneSource;
  handle: React.RefObject<PreviewHandle | null>;
  onTime: (t: number) => void;
  onTimeline: (timeline: Timeline) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const loaded = useRef<LoadedScene | undefined>(undefined);
  const time = useRef(0);
  const clockRef = useRef<Clock | undefined>(undefined);
  const lastReport = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [zones, setZones] = useState(false);
  const [duration, setDuration] = useState(0);
  const [shownTime, setShownTime] = useState(0);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  /** Read by the drawing (also during playback, without restarting it); `zones` is what the button shows. */
  const zonesRef = useRef(zones);
  // The page's callbacks change at every render: keep the latest without rebuilding the scene.
  const onTimeRef = useRef(onTime);
  onTimeRef.current = onTime;
  const onTimelineRef = useRef(onTimeline);
  onTimelineRef.current = onTimeline;

  const draw = useCallback(() => {
    const element = canvas.current;
    const scene = loaded.current?.scene;
    const ctx = element?.getContext('2d');
    if (!element || !scene || !ctx) return;
    const width = Math.min(MAX_PIXEL_WIDTH, Math.round(element.clientWidth * window.devicePixelRatio));
    const height = Math.round((width * FRAME.height) / FRAME.width);
    if (element.width !== width || element.height !== height) {
      element.width = width;
      element.height = height;
    }
    ctx.setTransform(width / FRAME.width, 0, 0, width / FRAME.width, 0, 0);
    scene.draw(ctx, Math.min(time.current, scene.duration));
    if (zonesRef.current) shadeSafeZones(ctx);
  }, []);

  const toggleZones = () => {
    zonesRef.current = !zonesRef.current;
    setZones(zonesRef.current);
    draw();
  };

  const report = useCallback((force = false) => {
    const now = performance.now();
    if (!force && now - lastReport.current < REPORT_EVERY_MS) return;
    lastReport.current = now;
    setShownTime(time.current);
    onTimeRef.current(time.current);
  }, []);

  const stop = useCallback(() => {
    for (const source of clockRef.current?.sources ?? []) source.stop();
    clockRef.current = undefined;
    setPlaying(false);
  }, []);

  const start = useCallback(async () => {
    const scene = loaded.current;
    if (!scene) return;
    const context = audioContext();
    await context.resume();
    if (time.current >= scene.scene.duration - 1 / FRAME.fps) time.current = 0;
    clockRef.current = {
      startT: time.current,
      startAt: context.currentTime,
      sources: startVoice(scene, context, time.current),
    };
    setPlaying(true);
  }, []);

  const seek = useCallback(
    (t: number, play = false) => {
      const wasPlaying = clockRef.current !== undefined;
      stop();
      time.current = Math.max(0, Math.min(t, loaded.current?.scene.duration ?? t));
      draw();
      report(true);
      if (play || wasPlaying) void start();
    },
    [draw, report, start, stop],
  );

  useEffect(() => {
    handle.current = { seek };
  }, [handle, seek]);

  // (Re)build the scene whenever the script changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadScene(source, audioContext())
      .then((result) => {
        if (cancelled) return;
        loaded.current = result;
        setError(undefined);
        setDuration(result.scene.duration);
        onTimelineRef.current(result.scene.timeline);
        const wasPlaying = clockRef.current !== undefined;
        if (wasPlaying) seek(time.current, true);
        else draw();
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(errorText(reason));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [source, draw, seek]);

  // Playback loop.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const run = clockRef.current;
      const scene = loaded.current?.scene;
      if (!run || !scene) return;
      time.current = run.startT + (audioContext().currentTime - run.startAt);
      if (time.current >= scene.duration) {
        if (loop) {
          seek(0, true);
          return;
        }
        time.current = scene.duration;
        stop();
      }
      draw();
      report(time.current >= scene.duration);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loop, draw, report, seek, stop]);

  // Redraw at the right resolution when the preview is resized.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => draw());
    observer.observe(element);
    return () => observer.disconnect();
  }, [draw]);

  useEffect(() => stop, [stop]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-[22px] border-[6px] border-ink bg-ink shadow-[var(--shadow-pop)]">
        <canvas
          ref={canvas}
          className="block aspect-[9/16] w-full cursor-pointer"
          onClick={() => (playing ? stop() : void start())}
          aria-label="Aperçu de la vidéo (cliquer pour lire ou mettre en pause)"
        />
        {loading && (
          <div className="absolute top-3 right-3 rounded-full bg-white/90 p-1.5">
            <Spinner size={14} label="Préparation de l’aperçu" />
          </div>
        )}
        {error && (
          <div className="absolute inset-x-3 bottom-3 rounded-lg bg-danger-soft p-3 text-xs text-danger" role="alert">
            Aperçu impossible : {error}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1">
        <IconButton
          icon={playing ? Pause : Play}
          label={playing ? 'Pause (Espace)' : 'Lire (Espace)'}
          onClick={() => (playing ? stop() : void start())}
        />
        <IconButton icon={SkipBack} label="Revenir au début" onClick={() => seek(0)} />
        <span className="ml-1 font-mono text-xs text-muted tabular-nums">
          {clock(shownTime)} / {clock(duration)}
        </span>
        <span className="flex-1" />
        <IconButton
          icon={Repeat}
          label={loop ? 'Lecture en boucle : oui' : 'Lecture en boucle : non'}
          onClick={() => setLoop(!loop)}
          className={loop ? 'bg-brand-50 text-brand-600' : ''}
        />
        <IconButton
          icon={Grid2x2}
          label={zones ? 'Masquer les zones TikTok' : 'Montrer les zones couvertes par TikTok'}
          onClick={toggleZones}
          className={zones ? 'bg-brand-50 text-brand-600' : ''}
        />
      </div>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={1 / FRAME.fps}
        value={shownTime}
        onChange={(event) => seek(Number(event.target.value))}
        aria-label="Position dans la vidéo"
        className="w-full accent-brand-500"
      />
      <PlaybackShortcut toggle={() => (clockRef.current ? stop() : void start())} />
    </div>
  );
}

/** Space plays / pauses, unless Alexis is typing. */
function PlaybackShortcut({ toggle }: { toggle: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.closest('input, textarea, select, [contenteditable="true"], button');
      if (event.code !== 'Space' || typing || event.repeat) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
  return null;
}
