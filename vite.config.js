import { defineConfig } from 'vite';

// Le site est hébergé dans un compte de stockage Azure (site web statique, voir tools/deploy-azure.sh), qui ne sait
// pas ajouter d'en-têtes de sécurité. La Content-Security-Policy est donc écrite dans index.html, en <meta>, au
// build seulement (en dev, Vite a besoin de son client HMR). Une CSP en <meta> ne connaît pas frame-ancestors.
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "media-src 'self' blob:", "connect-src 'self'", "font-src 'self'",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');

const securityMeta = {
  name: 'security-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig({
  plugins: [securityMeta],
  server: { port: 5173 },
  preview: { port: 4173 }, // comme en ligne : aucun en-tête de sécurité, seulement les <meta> du build
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
});
