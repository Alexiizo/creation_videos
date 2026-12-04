// `npm run screens [-- <url>]`: the Atelier seen for real. With an Atelier running (npm start), takes a screenshot of
// every screen (desktop, Claude panel open, mobile) into workspace/.atelier/screens/, runs the interactions that change
// nothing on disk, and fails on any console error or failed check. Then LOOK at the screenshots.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, chromium, type Page } from 'playwright';
import { loadEnv } from '../src/server/env';
import { STATE_DIR } from '../src/server/workspace';

const DEFAULT_PORT = 5173;
const OUT = join(STATE_DIR, 'screens');
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const SETTLE_MS = 1200;
/** Pages that draw the engine (preview, mascot) take longer to be ready. */
const DRAWING_SETTLE_MS = 2500;
const PANEL_KEY = 'atelier.claude-panel';

const ROUTES: readonly [name: string, hash: string, drawing?: boolean][] = [
  ['pilotage', '#/pilotage'],
  ['studio', '#/studio'],
  ['video', '#/studio/demo', true],
  ['mascottes', '#/mascottes'],
  ['nova', '#/mascottes/nova', true],
  ['savoir', '#/savoir'],
  ['reglages', '#/reglages'],
  ['radar', '#/radar'],
];

const problems: string[] = [];
const report = (line: string) => process.stdout.write(`${line}\n`);

function check(ok: boolean, what: string): void {
  report(`${ok ? '✓' : '✗'} ${what}`);
  if (!ok) problems.push(`échec : ${what}`);
}

async function open(browser: Browser, base: string, viewport: typeof DESKTOP, label: string): Promise<Page> {
  const page = await browser.newPage({ viewport });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`[${label}] ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`[${label}] ${error.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`[${label}] HTTP ${response.status()} ${response.url()}`);
  });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.evaluate((key) => localStorage.setItem(key, 'closed'), PANEL_KEY);
  return page;
}

async function shoot(page: Page, base: string, name: string, hash: string, drawing = false): Promise<void> {
  await page.goto(`${base}/${hash}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(drawing ? DRAWING_SETTLE_MS : SETTLE_MS);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}

async function desktop(browser: Browser, base: string): Promise<void> {
  const page = await open(browser, base, DESKTOP, 'bureau');
  for (const [name, hash, drawing] of ROUTES) await shoot(page, base, name, hash, drawing);
  await shoot(page, base, 'panel', '#/studio/demo', true);
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(OUT, 'panel.png') });
  await page.keyboard.press('Control+k');

  await page.goto(`${base}/#/radar`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Préparer la demande à Claude' }).click();
  const input = page.getByLabel('Ta demande à Claude');
  check((await input.inputValue()).length > 0, 'une demande proposée arrive dans le panneau Claude');
  await page.keyboard.press('Control+k');

  await page.goto(`${base}/#/mascottes/nova`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(SETTLE_MS);
  const canvas = page.locator('canvas').first();
  const before = await canvas.screenshot();
  await page.getByLabel('Couleur de la tenue').fill('#e4572e');
  await page.waitForTimeout(SETTLE_MS / 2);
  check(!before.equals(await canvas.screenshot()), 'le dessin de la mascotte suit son apparence');
  check(await page.getByText('Modifications non enregistrées').isVisible(), 'la barre d’enregistrement apparaît');
  await page.screenshot({ path: join(OUT, 'nova-edit.png') });
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await page.waitForTimeout(SETTLE_MS / 3);
  check(!(await page.getByText('Modifications non enregistrées').isVisible()), '« Annuler » abandonne la modification');
  await page.close();
}

async function mobile(browser: Browser, base: string): Promise<void> {
  const page = await open(browser, base, MOBILE, 'mobile');
  await shoot(page, base, 'mobile-pilotage', '#/pilotage');
  await shoot(page, base, 'mobile-video', '#/studio/demo', true);
  await page.close();
}

async function main(): Promise<void> {
  loadEnv();
  const base = process.argv[2] ?? `http://127.0.0.1:${process.env.ATELIER_PORT || DEFAULT_PORT}`;
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    await desktop(browser, base);
    await mobile(browser, base);
  } finally {
    await browser.close();
  }
  report(`Captures : ${OUT}`);
  if (problems.length > 0) {
    report(problems.join('\n'));
    process.exitCode = 1;
  } else {
    report('Aucune erreur console, toutes les vérifications passent. Regarde maintenant les captures.');
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`La recette a échoué : ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
