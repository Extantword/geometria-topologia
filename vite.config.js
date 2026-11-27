import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { readdirSync } from 'node:fs';

// HTTPS + host:true so the Quest browser can open it over Wi-Fi (WebXR needs a secure context).
// referencias/ holds third-party projects: keep Vite from scanning or watching them.
// Every .html file at the root is a page (index, thurston menu, one per geometry).
const pages = readdirSync('.').filter((f) => f.endsWith('.html'));

export default defineConfig({
  plugins: [basicSsl()],
  server: { host: true, port: 5173, watch: { ignored: ['**/referencias/**'] } },
  optimizeDeps: { entries: pages },
  build: { rollupOptions: { input: Object.fromEntries(pages.map((p) => [p.replace('.html', ''), p])) } },
});
