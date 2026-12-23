import { cloudflare } from '@cloudflare/vite-plugin';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { pullCount, projects } = JSON.parse(
  readFileSync(new URL('./src/data/github.json', import.meta.url), 'utf8'),
);
const facts: Record<string, number> = { pullCount, projectCount: projects.length };

export default defineConfig(({ mode }) => ({
  base: mode === 'cloudflare' ? '/' : './',
  build: { chunkSizeWarningLimit: 800 },
  ...(mode === 'cloudflare' && { environments: { client: { build: { rollupOptions: { input: ['index.html', 'stats.html'] } } } } }),
  plugins: [{
    name: 'github-facts',
    transformIndexHtml: (html) => html.replace(/\{\{(\w+)\}\}/g, (_, key) => String(facts[key])),
  }, mode === 'cloudflare' && cloudflare()],
}));
