import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { stars, opticsPulls, pullCount, projects } = JSON.parse(
  readFileSync(new URL('./src/data/github.json', import.meta.url), 'utf8'),
);
const facts: Record<string, number> = { stars: Math.floor(stars / 100) * 100, opticsPulls, pullCount, projectCount: projects.length };

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
  plugins: [{
    name: 'github-facts',
    transformIndexHtml: (html) => html.replace(/\{\{(\w+)\}\}/g, (_, key) => String(facts[key])),
  }],
});
