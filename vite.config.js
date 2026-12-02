import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// En-têtes de sécurité du site en ligne (Azure Static Web Apps) : ils vivent dans public/staticwebapp.config.json,
// et `npm run preview` les applique aussi, pour tester le build exactement comme en ligne (CSP comprise).
const swa = JSON.parse(readFileSync(new URL('./public/staticwebapp.config.json', import.meta.url), 'utf8'));

export default defineConfig({
  server: { port: 5173 },
  preview: { port: 4173, headers: swa.globalHeaders },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
});
