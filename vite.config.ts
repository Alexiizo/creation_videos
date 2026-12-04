// The interface (src/ui), served by the Atelier's own server through Vite's middleware (see src/server/main.ts).

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/ui',
  plugins: [react(), tailwindcss()],
  // The page's code is plain browser code: the engine (src/engine) and the shared types are imported as is.
  clearScreen: false,
});
