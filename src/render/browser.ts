// Opens the render page in headless Chromium. The page is served from http://localhost/ through request routing (no
// real server): localhost is a secure context, which WebCodecs requires.

import { join } from 'node:path';
import { build } from 'esbuild';
import { type Browser, chromium, type Page } from 'playwright';
import { FONTS_DIR, ROOT, safeJoin, WORKSPACE } from '../server/workspace';

const ORIGIN = 'http://localhost';
const ENTRY = join(ROOT, 'src', 'render', 'page', 'entry.ts');
const BROWSER_TARGET = 'chrome130';
const EMOJI_DIR = join(ROOT, 'node_modules', '@fontsource', 'noto-color-emoji');
const HTML =
  '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts/emoji/index.css"></head>' +
  '<body><script src="/engine.js"></script></body></html>';

export async function bundlePage(): Promise<string> {
  const result = await build({
    entryPoints: [ENTRY],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: BROWSER_TARGET,
    write: false,
    logLevel: 'silent',
  });
  const output = result.outputFiles[0];
  if (!output) throw new Error('The render page bundle is empty');
  return output.text;
}

export interface RenderPage {
  page: Page;
  close(): Promise<void>;
}

async function routeRequests(page: Page, script: string): Promise<void> {
  await page.route(`${ORIGIN}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    const relative = decodeURIComponent(pathname);
    if (relative === '/') return route.fulfill({ contentType: 'text/html', body: HTML });
    if (relative === '/engine.js') return route.fulfill({ contentType: 'text/javascript', body: script });
    try {
      if (relative.startsWith('/fonts/emoji/'))
        return await route.fulfill({ path: safeJoin(EMOJI_DIR, relative.slice(13)) });
      if (relative.startsWith('/fonts/')) return await route.fulfill({ path: safeJoin(FONTS_DIR, relative.slice(7)) });
      if (relative.startsWith('/workspace/')) {
        return await route.fulfill({ path: safeJoin(WORKSPACE, relative.slice(11)) });
      }
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ status: 404, body: '' });
  });
}

type Exposed = Record<string, (...args: never[]) => unknown>;

/** Opens the page; `expose` makes Node functions callable from the page (must exist before the page loads). */
export async function openRenderPage(expose: Exposed = {}): Promise<RenderPage> {
  const script = await bundlePage();
  const browser: Browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const [name, fn] of Object.entries(expose)) await page.exposeFunction(name, fn);
    await routeRequests(page, script);
    await page.goto(`${ORIGIN}/`);
    await page.evaluate(() => window.atelier.ready);
    if (errors.length > 0) throw new Error(`Render page errors:\n${errors.join('\n')}`);
    return { page, close: () => browser.close() };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

/** Decodes a `data:image/png;base64,…` URL. */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error('Not a data URL');
  return Buffer.from(dataUrl.slice(comma + 1), 'base64');
}
