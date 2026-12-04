// Entry of the Atelier's page. The fonts are loaded first: the live preview draws text in a canvas, and a canvas never
// waits for a font. A font that fails must not keep the Atelier closed: the problem is reported, the page opens.

import '@fontsource-variable/inter/opsz.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadFonts } from '../engine/fonts';
import { App } from './App';

const FONTS_URL = '/fonts/';

function mount(): void {
  const root = document.getElementById('root');
  if (!root) throw new Error('index.html has no #root element');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

loadFonts(FONTS_URL)
  .catch((error: unknown) => console.error('Polices non chargées : l’aperçu utilisera une police de secours.', error))
  .finally(mount);
