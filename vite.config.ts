import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';
import { facts, sitePages } from './content/build';

export default defineConfig(({ mode }) => ({
  base: mode === 'cloudflare' ? '/' : './',
  build: { chunkSizeWarningLimit: 800 },
  ...(mode === 'cloudflare' && { environments: { client: { build: { rollupOptions: { input: ['index.html', 'stats.html'] } } } } }),
  plugins: [{
    name: 'github-facts',
    transformIndexHtml: (html) => html.replace(/\{\{(\w+)\}\}/g, (_, key) => facts[key]),
  }, mode === 'cloudflare' && [sitePages(), cloudflare()]],
}));
