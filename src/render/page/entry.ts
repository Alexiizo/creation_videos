// Entry of the render page (bundled by esbuild, loaded in headless Chromium at http://localhost/).

import { loadFonts } from '../../engine/fonts';
import type { AtelierPage } from './api';
import { encodeVideo } from './encode';
import { drawSheet } from './sheet';
import { drawFrame, drawStills } from './stills';

const atelier: AtelierPage = {
  ready: loadFonts('/fonts/'),
  sheet: drawSheet,
  stills: drawStills,
  frame: drawFrame,
  encode: encodeVideo,
};

window.atelier = atelier;
