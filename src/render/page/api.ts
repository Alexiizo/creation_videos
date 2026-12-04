// What the render page exposes to Node (window.atelier). Types only: shared by the page bundle and the Node side.

import type { Crop, StillCell } from '../../engine/character/still';
import type { SceneSource } from '../../engine/load';
import type { Timeline } from '../../engine/timeline/types';
import type { Mascot } from '../../shared/schemas/mascot';

export interface SheetCell extends StillCell {
  label: string;
}

export interface SheetRequest {
  mascot: Mascot;
  title: string;
  cells: SheetCell[];
  columns: number;
  cellWidth: number;
  cellHeight: number;
  crop: Crop;
  background: string;
}

export type SceneRequest = SceneSource;

export interface StillsRequest extends SceneRequest {
  /** Times to show; default: the first frame, one frame per line, the last frame. */
  times?: number[];
  columns: number;
  cellWidth: number;
  /** Shade what TikTok's interface covers, to check nothing important sits there. */
  safeZones: boolean;
}

export interface FrameRequest extends SceneRequest {
  t: number;
  safeZones: boolean;
}

export interface EncodeRequest extends SceneRequest {
  fps: number;
  bitrate: number;
}

export interface EncodeResult {
  frames: number;
  codec: string;
  duration: number;
  /** Where each voice clip starts in the video (for the audio mix). */
  audio: Timeline['audio'];
}

export interface AtelierPage {
  /** Resolves once fonts are loaded. */
  ready: Promise<void>;
  /** Draws a contact sheet of a mascot and returns it as a PNG data URL. */
  sheet(request: SheetRequest): string;
  /** A contact sheet of a video's frames (PNG data URL). */
  stills(request: StillsRequest): Promise<string>;
  /** One full-size frame (PNG data URL). */
  frame(request: FrameRequest): Promise<string>;
  /** Encodes the whole video to H.264, streaming the bytes through window.atelierWrite. */
  encode(request: EncodeRequest): Promise<EncodeResult>;
}

declare global {
  interface Window {
    atelier: AtelierPage;
    /** Provided by Node during an encode: receives a base64 chunk of the H.264 stream. */
    atelierWrite(base64: string): Promise<void>;
    /** Provided by Node during an encode: frames done / total. */
    atelierProgress(done: number, total: number): Promise<void>;
  }
}
